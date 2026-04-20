/** Party ledger: append-only entries; running_balance = previous + debit − credit per (business, party). */

import { and, asc, desc, eq, gte, lt, lte, sql } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { partyLedgerEntries, parties, receipts } from "../../db/schema/index.js";
import type {
  PartyBalanceResponse,
  PartyLedgerEntryRow,
  PartyLedgerEntryType,
  PartyLedgerResponse,
  PartyLedgerSummary,
} from "../../types/party-ledger.types.js";
import type { DrizzleTx } from "../../utils/base-repository.js";
import {
  moneyAdd,
  moneyCompare,
  moneyIsNegative,
  moneyNegate,
  moneySubtract,
  toMoneyString,
} from "../../utils/money.js";
import { recordBusinessTransactionForLedgerEntry } from "../business-transactions/recorder.js";

function normalizeDateStartOfDay(value: Date): Date {
  const d = new Date(value);
  d.setHours(0, 0, 0, 0);
  return d;
}

function diffDays(from: Date, to: Date): number {
  const ms = normalizeDateStartOfDay(to).getTime() - normalizeDateStartOfDay(from).getTime();
  return Math.max(0, Math.floor(ms / (24 * 60 * 60 * 1000)));
}

export class PartyLedgerService {
  private executor(tx?: DrizzleTx) {
    return tx ?? db;
  }

  /** Get the latest running balance for a party. */
  async getCurrentBalance(businessId: number, partyId: number, tx?: DrizzleTx): Promise<string> {
    const exec = this.executor(tx);
    const rows = await exec
      .select({ running: partyLedgerEntries.running_balance })
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          eq(partyLedgerEntries.party_id, partyId)
        )
      )
      .orderBy(desc(partyLedgerEntries.created_at), desc(partyLedgerEntries.id))
      .limit(1);

    return toMoneyString(rows[0]?.running ?? "0");
  }

  /**
   * Ensure the first OPENING_BALANCE entry exists for a party.
   * This is used for new parties created after the migration.
   */
  async ensureOpeningBalanceEntry(
    businessId: number,
    partyId: number,
    openingBalance: string,
    tx: DrizzleTx
  ) {
    const existing = await tx
      .select({ id: partyLedgerEntries.id })
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          eq(partyLedgerEntries.party_id, partyId),
          eq(partyLedgerEntries.entry_type, "OPENING_BALANCE"),
          eq(partyLedgerEntries.reference_type, "PARTY"),
          eq(partyLedgerEntries.reference_id, partyId)
        )
      )
      .limit(1);

    if (existing.length) return;

    await this.appendEntry(
      {
        businessId,
        partyId,
        entryType: "OPENING_BALANCE",
        referenceType: "PARTY",
        referenceId: partyId,
        debitAmount: moneyIsNegative(openingBalance) ? null : toMoneyString(openingBalance),
        creditAmount: moneyIsNegative(openingBalance)
          ? toMoneyString(moneyNegate(openingBalance))
          : null,
        createdAt: new Date(),
      },
      tx
    );
  }

  /**
   * Append a single ledger entry and compute running_balance atomically.
   *
   * IMPORTANT: Must be called inside an existing transaction.
   */
  async appendEntry(
    args: {
      businessId: number;
      partyId: number;
      entryType: PartyLedgerEntryType;
      referenceId?: number | null;
      referenceType?: string | null;
      debitAmount?: string | null;
      creditAmount?: string | null;
      createdAt?: Date;
    },
    tx: DrizzleTx
  ) {
    const debit = args.debitAmount != null ? toMoneyString(args.debitAmount) : null;
    const credit = args.creditAmount != null ? toMoneyString(args.creditAmount) : null;

    if ((debit && credit) || (!debit && !credit)) {
      throw new Error("Ledger entry must have exactly one of debitAmount or creditAmount");
    }

    await tx.execute(
      sql`SELECT ${parties.id} FROM ${parties} WHERE ${parties.id} = ${args.partyId} AND ${parties.business_id} = ${args.businessId} FOR UPDATE`
    );

    const prev = await this.getCurrentBalance(args.businessId, args.partyId, tx);
    const afterDebit = debit ? moneyAdd(prev, debit) : prev;
    const next = credit ? moneySubtract(afterDebit, credit) : afterDebit;

    const inserted = await tx
      .insert(partyLedgerEntries)
      .values({
        business_id: args.businessId,
        party_id: args.partyId,
        entry_type: args.entryType,
        reference_id: args.referenceId ?? null,
        reference_type: args.referenceType ?? null,
        debit_amount: debit,
        credit_amount: credit,
        running_balance: next,
        created_at: args.createdAt ?? new Date(),
      })
      .returning();

    const row = inserted[0];
    const createdAt = row.created_at ?? args.createdAt ?? new Date();

    await recordBusinessTransactionForLedgerEntry(tx, {
      partyLedgerEntryId: row.id,
      businessId: args.businessId,
      partyId: args.partyId,
      entryType: args.entryType,
      referenceType: args.referenceType ?? null,
      referenceId: args.referenceId ?? null,
      debitAmount: debit,
      creditAmount: credit,
      createdAt,
    });

    return row;
  }

  /**
   * Fetch the full chronological ledger for a party.
   * Returns opening balance (first running balance), current balance, and totals.
   */
  async getPartyLedger(partyId: number, businessId: number): Promise<PartyLedgerResponse> {
    const partyRows = await db
      .select({ id: parties.id })
      .from(parties)
      .where(
        and(
          eq(parties.id, partyId),
          eq(parties.business_id, businessId),
          eq(parties.is_active, true)
        )
      )
      .limit(1);
    if (!partyRows.length) {
      throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    }

    const entries = await db
      .select()
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.party_id, partyId),
          eq(partyLedgerEntries.business_id, businessId)
        )
      )
      .orderBy(asc(partyLedgerEntries.created_at), asc(partyLedgerEntries.id));

    const mapped: PartyLedgerEntryRow[] = entries.map((e) => ({
      id: e.id,
      businessId: e.business_id,
      partyId: e.party_id,
      entryType: e.entry_type as PartyLedgerEntryType,
      referenceId: e.reference_id ?? null,
      referenceType: e.reference_type ?? null,
      debitAmount: e.debit_amount ?? null,
      creditAmount: e.credit_amount ?? null,
      runningBalance: toMoneyString(e.running_balance),
      createdAt: e.created_at,
    }));

    const openingBalance = mapped.length ? toMoneyString(mapped[0].runningBalance) : "0.00";
    const currentBalance = mapped.length
      ? toMoneyString(mapped[mapped.length - 1].runningBalance)
      : "0.00";

    const totals = await db
      .select({
        totalDebits: sql<string>`COALESCE(SUM(CAST(${partyLedgerEntries.debit_amount} AS numeric)), 0)`,
        totalCredits: sql<string>`COALESCE(SUM(CAST(${partyLedgerEntries.credit_amount} AS numeric)), 0)`,
      })
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.party_id, partyId),
          eq(partyLedgerEntries.business_id, businessId)
        )
      );

    return {
      partyId,
      openingBalance,
      currentBalance,
      totalDebits: toMoneyString(totals[0]?.totalDebits ?? 0),
      totalCredits: toMoneyString(totals[0]?.totalCredits ?? 0),
      entries: mapped,
    };
  }

  async getPartyBalance(partyId: number, businessId: number): Promise<PartyBalanceResponse> {
    const currentBalance = await this.getCurrentBalance(businessId, partyId);
    const isNeg = moneyCompare(currentBalance, "0.00") < 0;
    return {
      partyId,
      currentBalance,
      receivable: isNeg ? "0.00" : currentBalance,
      advance: isNeg ? toMoneyString(moneyNegate(currentBalance)) : "0.00",
    };
  }

  /**
   * Statement range helper:
   * - openingBalance: last running balance before startDate
   * - entries: entries between [startDate, endDate]
   * - closingBalance: last running balance within range, or openingBalance if none
   */
  async getStatementRange(businessId: number, partyId: number, startDate: Date, endDate: Date) {
    const start = normalizeDateStartOfDay(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const openingRow = await db
      .select({ running: partyLedgerEntries.running_balance })
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          eq(partyLedgerEntries.party_id, partyId),
          lt(partyLedgerEntries.created_at, start)
        )
      )
      .orderBy(desc(partyLedgerEntries.created_at), desc(partyLedgerEntries.id))
      .limit(1);

    const openingBalance = toMoneyString(openingRow[0]?.running ?? "0");

    const rangeEntries = await db
      .select()
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          eq(partyLedgerEntries.party_id, partyId),
          gte(partyLedgerEntries.created_at, start),
          lte(partyLedgerEntries.created_at, end)
        )
      )
      .orderBy(asc(partyLedgerEntries.created_at), asc(partyLedgerEntries.id));

    const mapped: PartyLedgerEntryRow[] = rangeEntries.map((e) => ({
      id: e.id,
      businessId: e.business_id,
      partyId: e.party_id,
      entryType: e.entry_type as PartyLedgerEntryType,
      referenceId: e.reference_id ?? null,
      referenceType: e.reference_type ?? null,
      debitAmount: e.debit_amount ?? null,
      creditAmount: e.credit_amount ?? null,
      runningBalance: toMoneyString(e.running_balance),
      createdAt: e.created_at,
    }));

    const closingBalance = mapped.length
      ? mapped[mapped.length - 1].runningBalance
      : openingBalance;

    const totals = await db
      .select({
        debit: sql<string>`COALESCE(SUM(CAST(${partyLedgerEntries.debit_amount} AS numeric)), 0)`,
        credit: sql<string>`COALESCE(SUM(CAST(${partyLedgerEntries.credit_amount} AS numeric)), 0)`,
      })
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          eq(partyLedgerEntries.party_id, partyId),
          gte(partyLedgerEntries.created_at, start),
          lte(partyLedgerEntries.created_at, end)
        )
      );

    return {
      openingBalance,
      closingBalance,
      entries: mapped,
      totals: {
        debit: toMoneyString(totals[0]?.debit ?? 0),
        credit: toMoneyString(totals[0]?.credit ?? 0),
      },
      period: {
        startDate: start,
        endDate: end,
        days: diffDays(start, end),
      },
    };
  }

  /**
   * Net opening from OPENING_BALANCE ledger lines, minus synthetic OPENING_BALANCE-method receipts
   * (customer credit opening materialized as receipts). Matches `openingBalance` in
   * {@link getAllPartyLedgerSummaries} for a single party — used to cap receipt “opening settlement” tags.
   */
  async getPartyNetOpeningBalanceFromLedger(
    businessId: number,
    partyId: number,
    tx?: DrizzleTx
  ): Promise<string> {
    const ex = this.executor(tx);
    const rows = await ex
      .select({
        openingDebit: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'OPENING_BALANCE' THEN CAST(${partyLedgerEntries.debit_amount} AS numeric) ELSE 0 END), 0)`,
        openingCredit: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'OPENING_BALANCE' THEN CAST(${partyLedgerEntries.credit_amount} AS numeric) ELSE 0 END), 0)`,
        openingAdvanceReceiptCredits: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'PAYMENT' AND ${partyLedgerEntries.reference_type} = 'RECEIPT' AND ${receipts.payment_method} = 'OPENING_BALANCE' THEN CAST(${partyLedgerEntries.credit_amount} AS numeric) ELSE 0 END), 0)`,
      })
      .from(partyLedgerEntries)
      .leftJoin(
        receipts,
        and(
          eq(partyLedgerEntries.reference_type, "RECEIPT"),
          eq(partyLedgerEntries.reference_id, receipts.id),
          eq(receipts.business_id, partyLedgerEntries.business_id)
        )
      )
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          eq(partyLedgerEntries.party_id, partyId)
        )
      );

    const row = rows[0];
    const openingDebit = toMoneyString(row?.openingDebit ?? "0");
    const openingCredit = toMoneyString(row?.openingCredit ?? "0");
    const openingAdvanceReceiptCredits = toMoneyString(row?.openingAdvanceReceiptCredits ?? "0");
    const obNet = moneySubtract(openingDebit, openingCredit);
    return toMoneyString(moneySubtract(obNet, openingAdvanceReceiptCredits));
  }

  /**
   * Ledger-driven party outstanding summaries for ALL parties.
   * Used by reporting (party outstanding report).
   *
   * Customer credit opening is materialized as a RECEIPT with payment_method OPENING_BALANCE (one
   * PAYMENT ledger credit). Those credits are folded into `openingBalance` here and excluded from
   * `totalPaid` so payables/debt CSV columns do not double-count the same advance vs money-in.
   */
  async getAllPartyLedgerSummaries(businessId: number): Promise<PartyLedgerSummary[]> {
    const totals = await db
      .select({
        partyId: parties.id,
        partyName: parties.name,
        partyType: parties.type,
        openingDebit: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'OPENING_BALANCE' THEN CAST(${partyLedgerEntries.debit_amount} AS numeric) ELSE 0 END), 0)`,
        openingCredit: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'OPENING_BALANCE' THEN CAST(${partyLedgerEntries.credit_amount} AS numeric) ELSE 0 END), 0)`,
        openingAdvanceReceiptCredits: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'PAYMENT' AND ${partyLedgerEntries.reference_type} = 'RECEIPT' AND ${receipts.payment_method} = 'OPENING_BALANCE' THEN CAST(${partyLedgerEntries.credit_amount} AS numeric) ELSE 0 END), 0)`,
        totalInvoiced: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'INVOICE' THEN CAST(${partyLedgerEntries.debit_amount} AS numeric) ELSE 0 END), 0)`,
        totalPaid: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'PAYMENT' AND (${partyLedgerEntries.reference_type} IS DISTINCT FROM 'RECEIPT' OR ${receipts.payment_method} IS DISTINCT FROM 'OPENING_BALANCE') THEN CAST(${partyLedgerEntries.credit_amount} AS numeric) ELSE 0 END), 0)`,
        totalCredited: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.entry_type} = 'CREDIT_NOTE' THEN CAST(${partyLedgerEntries.credit_amount} AS numeric) ELSE 0 END), 0)`,
      })
      .from(parties)
      .leftJoin(
        partyLedgerEntries,
        and(
          eq(partyLedgerEntries.party_id, parties.id),
          eq(partyLedgerEntries.business_id, parties.business_id)
        )
      )
      .leftJoin(
        receipts,
        and(
          eq(partyLedgerEntries.reference_type, "RECEIPT"),
          eq(partyLedgerEntries.reference_id, receipts.id),
          eq(receipts.business_id, parties.business_id)
        )
      )
      .where(and(eq(parties.business_id, businessId), eq(parties.is_active, true)))
      .groupBy(parties.id, parties.name, parties.type);

    const latest = await db.execute(sql`
      SELECT DISTINCT ON (party_id)
        party_id,
        running_balance
      FROM party_ledger_entries
      WHERE business_id = ${businessId}
      ORDER BY party_id, created_at DESC, id DESC;
    `);

    type LatestRow = { party_id: number; running_balance: string };
    const hasRows = (v: unknown): v is { rows: LatestRow[] } =>
      !!v && typeof v === "object" && "rows" in v && Array.isArray((v as { rows: unknown }).rows);
    const asArray = (v: unknown): LatestRow[] => (Array.isArray(v) ? (v as LatestRow[]) : []);

    const latestRows: LatestRow[] = hasRows(latest) ? latest.rows : asArray(latest);
    const latestMap = new Map<number, string>(
      (latestRows || []).map((r) => [Number(r.party_id), toMoneyString(r.running_balance)])
    );

    return totals.map((t) => {
      const obNet = moneySubtract(
        toMoneyString(t.openingDebit ?? "0"),
        toMoneyString(t.openingCredit ?? "0")
      );
      const openingAdvanceReceiptCredits = toMoneyString(t.openingAdvanceReceiptCredits ?? "0");
      const openingBalance = toMoneyString(moneySubtract(obNet, openingAdvanceReceiptCredits));
      const outstanding = latestMap.get(t.partyId) ?? "0.00";
      return {
        partyId: t.partyId,
        partyName: t.partyName,
        partyType: t.partyType,
        openingBalance,
        totalInvoiced: toMoneyString(t.totalInvoiced ?? "0"),
        totalPaid: toMoneyString(t.totalPaid ?? "0"),
        totalCredited: toMoneyString(t.totalCredited ?? "0"),
        outstanding,
      };
    });
  }
}

export const partyLedgerService = new PartyLedgerService();

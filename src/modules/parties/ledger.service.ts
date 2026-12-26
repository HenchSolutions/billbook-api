/** Party ledger: append-only entries; running_balance = previous + debit − credit per (business, party). */

import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import {
  creditNotes,
  invoices,
  parties,
  partyLedgerEntries,
  payments,
  receipts,
} from "../../db/schema/index.js";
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
  moneyNegate,
  moneySubtract,
  moneySum,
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

/** Opening balance first, then by calendar day; entries of one day stay in the order they were saved. */
export function orderEntriesByDocumentDate(
  entries: (Omit<PartyLedgerEntryRow, "runningBalance"> & { isOpening: boolean })[]
): PartyLedgerEntryRow[] {
  const earliest = new Date(Math.min(...entries.map((e) => e.entryDate.getTime())));
  let balance = "0.00";
  return entries
    .map(({ isOpening, ...e }) => ({
      ...e,
      order: isOpening ? 0 : normalizeDateStartOfDay(e.entryDate).getTime(),
      entryDate: isOpening ? earliest : e.entryDate,
    }))
    .sort((a, b) => a.order - b.order || a.id - b.id)
    .map(({ order: _order, ...e }) => {
      balance = moneySubtract(moneyAdd(balance, e.debitAmount ?? "0"), e.creditAmount ?? "0");
      return { ...e, runningBalance: balance };
    });
}

export class PartyLedgerService {
  private executor(tx?: DrizzleTx) {
    return tx ?? db;
  }

  private async getLatestEntry(businessId: number, partyId: number, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const rows = await exec
      .select({
        running: partyLedgerEntries.running_balance,
        createdAt: partyLedgerEntries.created_at,
      })
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          eq(partyLedgerEntries.party_id, partyId)
        )
      )
      .orderBy(desc(partyLedgerEntries.created_at), desc(partyLedgerEntries.id))
      .limit(1);
    return rows[0];
  }

  /** Get the latest running balance for a party. */
  async getCurrentBalance(businessId: number, partyId: number, tx?: DrizzleTx): Promise<string> {
    const latest = await this.getLatestEntry(businessId, partyId, tx);
    return toMoneyString(latest?.running ?? "0");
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

    const latest = await this.getLatestEntry(args.businessId, args.partyId, tx);
    const prev = toMoneyString(latest?.running ?? "0");
    // Callers pass app-server or database time. If those clocks differ, an entry dated before the
    // previous one would drop out of the balance, so never go back in time.
    const requestedAt = args.createdAt ?? new Date();
    const entryAt =
      latest?.createdAt && latest.createdAt > requestedAt ? latest.createdAt : requestedAt;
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
        created_at: entryAt,
      })
      .returning();

    const row = inserted[0];
    const createdAt = row.created_at ?? entryAt;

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
   * A party's entries in the order an account reads: by the date on the document, not the day it was
   * typed in, with the balance recalculated in that order. Stored balances stay in save order, and
   * the last balance is the same either way.
   */
  private async getEntriesByDocumentDate(
    businessId: number,
    partyId: number
  ): Promise<PartyLedgerEntryRow[]> {
    const rows = await db
      .select({
        entry: partyLedgerEntries,
        invoiceDate: invoices.invoice_date,
        receivedAt: receipts.received_at,
        receiptMethod: receipts.payment_method,
        paidAt: payments.paid_at,
        documentNumber: sql<
          string | null
        >`COALESCE(${invoices.invoice_number}, ${receipts.receipt_number}, ${payments.payment_number}, ${creditNotes.credit_note_number})`,
      })
      .from(partyLedgerEntries)
      .leftJoin(
        invoices,
        and(
          eq(partyLedgerEntries.reference_type, "INVOICE"),
          eq(partyLedgerEntries.reference_id, invoices.id),
          eq(invoices.business_id, businessId)
        )
      )
      .leftJoin(
        receipts,
        and(
          inArray(partyLedgerEntries.reference_type, ["RECEIPT", "RECEIPT_VOID"]),
          eq(partyLedgerEntries.reference_id, receipts.id),
          eq(receipts.business_id, businessId)
        )
      )
      .leftJoin(
        payments,
        and(
          inArray(partyLedgerEntries.reference_type, ["OUTBOUND_PAYMENT", "OUTBOUND_PAYMENT_VOID"]),
          eq(partyLedgerEntries.reference_id, payments.id),
          eq(payments.business_id, businessId)
        )
      )
      .leftJoin(
        creditNotes,
        and(
          inArray(partyLedgerEntries.reference_type, ["CREDIT_NOTE", "CREDIT_NOTE_VOID"]),
          eq(partyLedgerEntries.reference_id, creditNotes.id),
          eq(creditNotes.business_id, businessId)
        )
      )
      .where(
        and(
          eq(partyLedgerEntries.party_id, partyId),
          eq(partyLedgerEntries.business_id, businessId)
        )
      );

    return orderEntriesByDocumentDate(
      rows.map(({ entry: e, invoiceDate, receivedAt, receiptMethod, paidAt, documentNumber }) => ({
        id: e.id,
        businessId: e.business_id,
        partyId: e.party_id,
        entryType: e.entry_type as PartyLedgerEntryType,
        referenceId: e.reference_id ?? null,
        referenceType: e.reference_type ?? null,
        documentNumber,
        isOpening: e.reference_type === "PARTY" || receiptMethod === "OPENING_BALANCE",
        // A cancellation counts from the day it was made, so past statements stay as they were sent.
        entryDate: e.reference_type?.endsWith("_VOID")
          ? e.created_at
          : (invoiceDate ?? receivedAt ?? paidAt ?? e.created_at),
        debitAmount: e.debit_amount ?? null,
        creditAmount: e.credit_amount ?? null,
        createdAt: e.created_at,
      }))
    );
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

    const mapped = await this.getEntriesByDocumentDate(businessId, partyId);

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

  /** Latest running balance of each party; a party without ledger entries is left out. */
  async getCurrentBalances(businessId: number, partyIds: number[]) {
    const rows = await db
      .selectDistinctOn([partyLedgerEntries.party_id], {
        partyId: partyLedgerEntries.party_id,
        currentBalance: partyLedgerEntries.running_balance,
      })
      .from(partyLedgerEntries)
      .where(
        and(
          eq(partyLedgerEntries.business_id, businessId),
          inArray(partyLedgerEntries.party_id, partyIds)
        )
      )
      .orderBy(
        partyLedgerEntries.party_id,
        desc(partyLedgerEntries.created_at),
        desc(partyLedgerEntries.id)
      );
    return rows.map((r) => ({ ...r, currentBalance: toMoneyString(r.currentBalance) }));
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

    const all = await this.getEntriesByDocumentDate(businessId, partyId);
    const openingBalance = all.filter((e) => e.entryDate < start).pop()?.runningBalance ?? "0.00";
    const mapped = all.filter((e) => e.entryDate >= start && e.entryDate <= end);
    const closingBalance = mapped.length
      ? mapped[mapped.length - 1].runningBalance
      : openingBalance;

    return {
      openingBalance,
      closingBalance,
      entries: mapped,
      totals: {
        debit: moneySum(mapped.map((e) => e.debitAmount ?? "0")),
        credit: moneySum(mapped.map((e) => e.creditAmount ?? "0")),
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
        totalPaid: sql<string>`COALESCE(SUM(CASE WHEN ${partyLedgerEntries.reference_type} = 'RECEIPT_VOID' THEN -CAST(${partyLedgerEntries.debit_amount} AS numeric) WHEN ${partyLedgerEntries.entry_type} = 'PAYMENT' AND ${partyLedgerEntries.reference_type} IS DISTINCT FROM 'OUTBOUND_PAYMENT_VOID' AND (${partyLedgerEntries.reference_type} IS DISTINCT FROM 'RECEIPT' OR ${receipts.payment_method} IS DISTINCT FROM 'OPENING_BALANCE') THEN CAST(${partyLedgerEntries.credit_amount} AS numeric) ELSE 0 END), 0)`,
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

/**
 * Party Ledger — Internal abstraction for computing a party's financial position.
 *
 * INVARIANT: A party's outstanding balance is ALWAYS derived from:
 *   opening_balance + SUM(finalized_invoices) - SUM(payments) - SUM(finalized_credit_notes)
 *
 * This module is the single source of truth for party balances.
 * External APIs should NOT expose this yet (v1), but internal logic
 * (reporting, outstanding calculations) MUST use this to ensure correctness.
 *
 * The ledger does not mutate any data — it is a read-only projection
 * over invoices, payments, and credit notes.
 */
import { eq, and, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { parties, invoices, payments, creditNotes } from "../../db/schema/index.js";
import { moneyAdd, moneySubtract, toMoneyString } from "../../utils/money.js";

export interface PartyLedgerEntry {
  type: "OPENING_BALANCE" | "INVOICE" | "PAYMENT" | "CREDIT_NOTE";
  referenceId: number | null;
  amount: string;
  date: Date;
  description: string;
}

/** WHY: All money fields are strings to comply with Rule 1 — money never touches JS number. */
export interface PartyLedgerSummary {
  partyId: number;
  partyName: string;
  partyType: string;
  openingBalance: string;
  totalInvoiced: string;
  totalPaid: string;
  totalCredited: string;
  /** outstanding = openingBalance + totalInvoiced - totalPaid - totalCredited */
  outstanding: string;
}

export class PartyLedgerService {
  /**
   * Compute the full ledger summary for a single party.
   * Outstanding = opening_balance + invoiced - paid - credited
   */
  async getPartyLedgerSummary(
    partyId: number,
    businessId: number
  ): Promise<PartyLedgerSummary | null> {
    // Fetch party
    const partyRows = await db
      .select()
      .from(parties)
      .where(
        and(
          eq(parties.id, partyId),
          eq(parties.business_id, businessId),
          eq(parties.is_deleted, false)
        )
      )
      .limit(1);

    if (partyRows.length === 0) return null;
    const party = partyRows[0];
    const openingBalance = toMoneyString(party.opening_balance);

    // Sum of finalized invoice amounts for this party
    const invoiceResult = await db
      .select({
        total: sql`COALESCE(SUM(CAST(${invoices.total_amount} AS numeric)), 0)`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.party_id, partyId),
          eq(invoices.business_id, businessId),
          eq(invoices.status, "FINAL"),
          eq(invoices.is_deleted, false)
        )
      );
    const totalInvoiced = toMoneyString(invoiceResult[0]?.total as string | null);

    // Sum of all payments against this party's invoices
    const paymentResult = await db
      .select({
        total: sql`COALESCE(SUM(CAST(${payments.amount} AS numeric)), 0)`,
      })
      .from(payments)
      .innerJoin(invoices, eq(payments.invoice_id, invoices.id))
      .where(
        and(
          eq(invoices.party_id, partyId),
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false)
        )
      );
    const totalPaid = toMoneyString(paymentResult[0]?.total as string | null);

    // Sum of finalized credit notes against this party's invoices
    const creditResult = await db
      .select({
        total: sql`COALESCE(SUM(CAST(${creditNotes.amount} AS numeric)), 0)`,
      })
      .from(creditNotes)
      .innerJoin(invoices, eq(creditNotes.invoice_id, invoices.id))
      .where(
        and(
          eq(invoices.party_id, partyId),
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.status, "FINAL"),
          eq(creditNotes.is_deleted, false)
        )
      );
    const totalCredited = toMoneyString(creditResult[0]?.total as string | null);

    // INVARIANT: outstanding = openingBalance + totalInvoiced - totalPaid - totalCredited
    // WHY: Decimal-safe subtraction prevents float drift on accumulated balances
    const outstanding = moneySubtract(
      moneyAdd(openingBalance, totalInvoiced),
      moneyAdd(totalPaid, totalCredited)
    );

    return {
      partyId: party.id,
      partyName: party.name,
      partyType: party.type,
      openingBalance,
      totalInvoiced,
      totalPaid,
      totalCredited,
      outstanding,
    };
  }

  /**
   * Compute ledger summaries for ALL non-deleted parties of a business.
   * Used by reporting to show party-wise outstanding.
   */
  async getAllPartyLedgerSummaries(businessId: number): Promise<PartyLedgerSummary[]> {
    // Fetch all active parties
    const allParties = await db
      .select()
      .from(parties)
      .where(and(eq(parties.business_id, businessId), eq(parties.is_deleted, false)));

    const summaries: PartyLedgerSummary[] = [];

    for (const party of allParties) {
      const summary = await this.getPartyLedgerSummary(party.id, businessId);
      if (summary) summaries.push(summary);
    }

    return summaries;
  }
}

export const partyLedgerService = new PartyLedgerService();

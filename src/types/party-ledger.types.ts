import type { PartyLedgerEntryType } from "../constants/index.js";

export type { PartyLedgerEntryType };

/** Single row in the party ledger (API / service shape, camelCase). */
export interface PartyLedgerEntryRow {
  id: number;
  businessId: number;
  partyId: number;
  entryType: PartyLedgerEntryType;
  referenceId: number | null;
  referenceType: string | null;
  debitAmount: string | null;
  creditAmount: string | null;
  runningBalance: string;
  /** Number printed on the bill, receipt, payment or credit note. */
  documentNumber: string | null;
  /** Date on the document; `createdAt` is when it was saved. */
  entryDate: Date;
  createdAt: Date;
}

export interface PartyLedgerResponse {
  partyId: number;
  openingBalance: string;
  currentBalance: string;
  totalDebits: string;
  totalCredits: string;
  entries: PartyLedgerEntryRow[];
}

/**
 * Internal summary used by reporting/dashboard.
 * All money fields are strings.
 */
export interface PartyLedgerSummary {
  partyId: number;
  partyName: string;
  partyType: string;
  openingBalance: string;
  totalInvoiced: string;
  totalPaid: string;
  totalCredited: string;
  outstanding: string;
}

export interface PartyBalanceResponse {
  partyId: number;
  currentBalance: string;
  receivable: string;
  advance: string;
}

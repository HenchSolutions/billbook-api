import type { invoiceCommunications } from "../db/schema/index.js";

type InvoiceCommunicationSelect = typeof invoiceCommunications.$inferSelect;

export type AuditLookupIds = {
  itemIds: number[];
  partyIds: number[];
  categoryIds: number[];
  stockEntryIds: number[];
  invoiceIds: number[];
  paymentIds: number[];
  creditNoteIds: number[];
  unitIds: number[];
  invoiceCommunicationIds: number[];
  userIds: number[];
};

export type AuditLookupRows = {
  itemRows: Array<{ id: number; name: string }>;
  partyRows: Array<{ id: number; name: string }>;
  categoryRows: Array<{ id: number; name: string }>;
  stockEntryRows: Array<{
    id: number;
    itemId: number;
    purchaseDate: string;
    supplierId: number | null;
  }>;
  invoiceRows: Array<{ id: number; invoiceNumber: string }>;
  paymentRows: Array<{
    id: number;
    partyId: number | null;
    amount: string;
    method: string;
  }>;
  creditNoteRows: Array<{ id: number; creditNoteNumber: string }>;
  unitRows: Array<{ id: number; label: string; value: string }>;
  invoiceCommunicationRows: Array<{
    id: number;
    invoiceId: number;
    channel: InvoiceCommunicationSelect["channel"];
    action: InvoiceCommunicationSelect["action"];
  }>;
  userRows: Array<{
    id: number;
    firstName: string | null;
    lastName: string | null;
    email: string;
  }>;
};

/** Mutable id sets while scanning audit logs before DB lookup. */
export type AuditLogIdSets = {
  itemIds: Set<number>;
  partyIds: Set<number>;
  categoryIds: Set<number>;
  stockEntryIds: Set<number>;
  invoiceIds: Set<number>;
  paymentIds: Set<number>;
  creditNoteIds: Set<number>;
  unitIds: Set<number>;
  invoiceCommunicationIds: Set<number>;
  userIds: Set<number>;
};

/** Resolved labels for audit log enrichment. */
export type AuditLogLookupMaps = {
  itemNames: Map<number, string>;
  partyNames: Map<number, string>;
  categoryNames: Map<number, string>;
  stockEntryLabels: Map<number, string>;
  invoiceNumbers: Map<number, string>;
  paymentLabels: Map<number, string>;
  creditNoteNumbers: Map<number, string>;
  unitLabels: Map<number, string>;
  invoiceCommunicationLabels: Map<number, string>;
  userNames: Map<number, string>;
};

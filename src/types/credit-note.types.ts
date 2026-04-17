import { type InferSelectModel } from "drizzle-orm";
import { creditNotes, parties } from "../db/schema/index.js";

type CreditNoteRow = InferSelectModel<typeof creditNotes>;
type PartyRow = InferSelectModel<typeof parties>;

/** Input row for replacing credit note allocations. */
export type CreditNoteAllocationInput = { invoiceId: number; amount: string };

/** Source invoice + party (from `invoice: { with: { party: true } }`). */
export type CreditNoteInvoiceWithParty = {
  party_id: number | null;
  invoice_number: string | null;
  party?: PartyRow | null;
};

export type CreditNoteForResponse = CreditNoteRow & {
  invoice?: CreditNoteInvoiceWithParty | null;
};

/** Row from creditNoteService.getOwnedCreditNoteWithRelations */
export type CreditNoteWithRelations = {
  id: number;
  business_id: number;
  invoice_id: number;
  credit_note_number: string;
  amount: string;
  reason: string | null;
  status: string;
  affects_inventory: boolean;
  is_deleted: boolean;
  deleted_at: Date | null;
  created_by: number | null;
  created_at: Date;
  updated_at: Date;
  invoice?: CreditNoteInvoiceWithParty | null;
  allocations?: Array<{
    id: number;
    credit_note_id: number;
    invoice_id: number;
    amount: string;
    created_at: Date;
    invoice?: { invoice_number: string | null } | null;
  }>;
};

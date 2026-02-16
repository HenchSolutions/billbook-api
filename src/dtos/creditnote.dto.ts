import { InferSelectModel } from "drizzle-orm";
import { creditNotes } from "../db/schema/index.js";

// Credit Note Response DTOs

type CreditNoteRow = InferSelectModel<typeof creditNotes>;

export interface CreditNoteResponseDto {
  id: number;
  businessId: number;
  invoiceId: number;
  creditNoteNumber: string;
  amount: string;
  reason: string | null;
  status: string;
  affectsInventory: boolean;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreditNoteListResponseDto {
  creditNotes: CreditNoteResponseDto[];
  count: number;
}

// Mapper functions

export function toCreditNoteResponseDto(cn: CreditNoteRow): CreditNoteResponseDto {
  return {
    id: cn.id,
    businessId: cn.business_id,
    invoiceId: cn.invoice_id,
    creditNoteNumber: cn.credit_note_number,
    amount: cn.amount,
    reason: cn.reason,
    status: cn.status,
    affectsInventory: cn.affects_inventory,
    deletedAt: cn.deleted_at,
    createdAt: cn.created_at,
    updatedAt: cn.updated_at,
  };
}

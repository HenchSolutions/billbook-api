import { InferSelectModel } from "drizzle-orm";
import { creditNotes } from "../db/schema";

// Credit Note Response DTOs

type CreditNoteRow = InferSelectModel<typeof creditNotes>;

export interface CreditNoteResponseDto {
  id: number;
  invoiceId: number;
  creditNoteNumber: string;
  amount: string;
  reason: string | null;
  status: string;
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
    invoiceId: cn.invoice_id,
    creditNoteNumber: cn.credit_note_number,
    amount: cn.amount,
    reason: cn.reason,
    status: cn.status,
    createdAt: cn.created_at,
    updatedAt: cn.updated_at,
  };
}

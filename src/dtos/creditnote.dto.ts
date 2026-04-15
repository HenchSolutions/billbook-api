import { InferSelectModel } from "drizzle-orm";
import { creditNotes } from "../db/schema/index.js";
import { moneyAdd, moneySubtract, toMoneyString } from "../utils/money.js";

type CreditNoteRow = InferSelectModel<typeof creditNotes>;

/** Row from creditNoteService.getOwnedCreditNoteWithRelations */
export type CreditNoteWithRelations = {
  id: number;
  business_id: number;
  invoice_id: number;
  credit_note_number: string;
  amount: string;
  reason: string | null;
  status: string;
  is_deleted: boolean;
  deleted_at: Date | null;
  created_by: number | null;
  created_at: Date;
  updated_at: Date;
  invoice?: { party_id: number | null; invoice_number: string | null } | null;
  allocations?: Array<{
    id: number;
    credit_note_id: number;
    invoice_id: number;
    amount: string;
    created_at: Date;
    invoice?: { invoice_number: string | null } | null;
  }>;
};

export interface CreditNoteResponseDto {
  id: number;
  businessId: number;
  invoiceId: number;
  creditNoteNumber: string;
  /** Credit note face value (same role as receipt `totalAmount`). */
  amount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  reason: string | null;
  status: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreditNoteAllocationDetailDto {
  id: number;
  invoiceId: number;
  amount: string;
  invoiceNumber: string | null;
  createdAt: Date;
}

export interface CreditNoteDetailDto extends CreditNoteResponseDto {
  allocations: CreditNoteAllocationDetailDto[];
}

export interface CreditNoteListResponseDto {
  creditNotes: CreditNoteResponseDto[];
  count: number;
}

export function toCreditNoteResponseDto(
  cn: CreditNoteRow,
  allocationRows?: ReadonlyArray<{ amount: string | number }>
): CreditNoteResponseDto {
  let allocSum = "0.00";
  for (const a of allocationRows ?? []) {
    allocSum = moneyAdd(allocSum, toMoneyString(a.amount));
  }
  const total = toMoneyString(cn.amount);
  return {
    id: cn.id,
    businessId: cn.business_id,
    invoiceId: cn.invoice_id,
    creditNoteNumber: cn.credit_note_number,
    amount: total,
    allocatedAmount: allocSum,
    unallocatedAmount: moneySubtract(total, allocSum),
    reason: cn.reason,
    status: cn.status,
    deletedAt: cn.deleted_at,
    createdAt: cn.created_at,
    updatedAt: cn.updated_at,
  };
}

export function toCreditNoteDetailDto(cn: CreditNoteWithRelations): CreditNoteDetailDto {
  const allocs = cn.allocations ?? [];
  const base = toCreditNoteResponseDto(cn as CreditNoteRow, allocs);
  const allocations: CreditNoteAllocationDetailDto[] = allocs.map((a) => ({
    id: a.id,
    invoiceId: a.invoice_id,
    amount: toMoneyString(a.amount),
    invoiceNumber: a.invoice?.invoice_number ?? null,
    createdAt: a.created_at,
  }));
  return {
    ...base,
    allocations,
  };
}

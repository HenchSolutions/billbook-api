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
  affects_inventory: boolean;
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
  amount: string;
  reason: string | null;
  status: string;
  affectsInventory: boolean;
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
  allocatedAmount: string;
  unallocatedAmount: string;
  allocations: CreditNoteAllocationDetailDto[];
}

export interface CreditNoteListResponseDto {
  creditNotes: CreditNoteResponseDto[];
  count: number;
}

export function toCreditNoteResponseDto(cn: CreditNoteRow): CreditNoteResponseDto {
  return {
    id: cn.id,
    businessId: cn.business_id,
    invoiceId: cn.invoice_id,
    creditNoteNumber: cn.credit_note_number,
    amount: toMoneyString(cn.amount),
    reason: cn.reason,
    status: cn.status,
    affectsInventory: cn.affects_inventory,
    deletedAt: cn.deleted_at,
    createdAt: cn.created_at,
    updatedAt: cn.updated_at,
  };
}

export function toCreditNoteDetailDto(cn: CreditNoteWithRelations): CreditNoteDetailDto {
  const base = toCreditNoteResponseDto(cn as CreditNoteRow);
  let allocSum = "0.00";
  const allocations: CreditNoteAllocationDetailDto[] = (cn.allocations ?? []).map((a) => {
    allocSum = moneyAdd(allocSum, toMoneyString(a.amount));
    return {
      id: a.id,
      invoiceId: a.invoice_id,
      amount: toMoneyString(a.amount),
      invoiceNumber: a.invoice?.invoice_number ?? null,
      createdAt: a.created_at,
    };
  });
  const total = toMoneyString(cn.amount);
  return {
    ...base,
    allocatedAmount: allocSum,
    unallocatedAmount: moneySubtract(total, allocSum),
    allocations,
  };
}

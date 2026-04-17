import type {
  CreditNoteAllocationInput,
  CreditNoteForResponse,
  CreditNoteInvoiceWithParty,
  CreditNoteWithRelations,
} from "../types/credit-note.types.js";
import { moneyAdd, moneySubtract, toMoneyString } from "../utils/money.js";

export type {
  CreditNoteAllocationInput,
  CreditNoteForResponse,
  CreditNoteInvoiceWithParty,
  CreditNoteWithRelations,
};

export interface CreditNotePartySummaryDto {
  partyId: number;
  partyName: string | null;
  partyCode: string | null;
  partyType: string | null;
  partyPhone: string | null;
  partyGstin: string | null;
}

export interface CreditNoteResponseDto {
  id: number;
  businessId: number;
  invoiceId: number;
  sourceInvoiceNumber: string | null;
  creditNoteNumber: string;
  amount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
  reason: string | null;
  status: string;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  party: CreditNotePartySummaryDto | null;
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

function toCreditNotePartySummary(invoice: CreditNoteInvoiceWithParty | null | undefined) {
  const partyId = invoice?.party_id;
  if (partyId == null) return null;
  const p = invoice?.party;
  const summary: CreditNotePartySummaryDto = {
    partyId,
    partyName: p?.name ?? null,
    partyCode: p?.party_code ?? null,
    partyType: p?.type ?? null,
    partyPhone: p?.phone ?? null,
    partyGstin: p?.gstin ?? null,
  };
  return summary;
}

export function toCreditNoteResponseDto(
  cn: CreditNoteForResponse,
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
    sourceInvoiceNumber: cn.invoice?.invoice_number ?? null,
    creditNoteNumber: cn.credit_note_number,
    amount: total,
    allocatedAmount: allocSum,
    unallocatedAmount: moneySubtract(total, allocSum),
    reason: cn.reason,
    status: cn.status,
    deletedAt: cn.deleted_at,
    createdAt: cn.created_at,
    updatedAt: cn.updated_at,
    party: toCreditNotePartySummary(cn.invoice ?? undefined),
  };
}

export function toCreditNoteDetailDto(cn: CreditNoteWithRelations): CreditNoteDetailDto {
  const allocs = cn.allocations ?? [];
  const base = toCreditNoteResponseDto(cn, allocs);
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

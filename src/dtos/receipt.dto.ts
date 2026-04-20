import type { ReceiptWithRelations } from "../types/receipt.types.js";
import { moneyAdd, moneySubtract, toMoneyString } from "../utils/money.js";

export type { ReceiptAllocationInput, ReceiptWithRelations } from "../types/receipt.types.js";

export interface ReceiptAllocationDetailDto {
  id: number;
  invoiceId: number;
  amount: string;
  invoiceNumber: string | null;
  createdAt: Date;
}

export interface ReceiptDetailDto {
  id: number;
  receiptNumber: string;
  financialYear: string;
  partyId: number;
  partyName: string | null;
  totalAmount: string;
  /** Sum of invoice allocations plus {@link openingBalanceSettlementAmount}. */
  allocatedAmount: string;
  unallocatedAmount: string;
  /** Portion of this receipt tagged against customer debit opening (not an invoice). */
  openingBalanceSettlementAmount: string;
  paymentMethod: string;
  referenceNumber: string | null;
  notes: string | null;
  receivedAt: Date;
  createdAt: Date;
  allocations: ReceiptAllocationDetailDto[];
}

export function toReceiptDetailDto(receipt: ReceiptWithRelations): ReceiptDetailDto {
  let allocSum = "0.00";
  const allocations: ReceiptAllocationDetailDto[] = (receipt.allocations ?? []).map((a) => {
    allocSum = moneyAdd(allocSum, toMoneyString(a.amount));
    return {
      id: a.id,
      invoiceId: a.invoice_id,
      amount: toMoneyString(a.amount),
      invoiceNumber: a.invoice?.invoice_number ?? null,
      createdAt: a.created_at,
    };
  });
  const total = toMoneyString(receipt.total_amount);
  const openingSettled = toMoneyString(receipt.opening_balance_settlement_amount ?? "0");
  const taggedTotal = moneyAdd(allocSum, openingSettled);
  return {
    id: receipt.id,
    receiptNumber: receipt.receipt_number,
    financialYear: receipt.financial_year,
    partyId: receipt.party_id,
    partyName: receipt.party?.name ?? null,
    totalAmount: total,
    allocatedAmount: taggedTotal,
    unallocatedAmount: moneySubtract(total, taggedTotal),
    openingBalanceSettlementAmount: openingSettled,
    paymentMethod: receipt.payment_method,
    referenceNumber: receipt.reference_number,
    notes: receipt.notes,
    receivedAt: receipt.received_at,
    createdAt: receipt.created_at,
    allocations,
  };
}

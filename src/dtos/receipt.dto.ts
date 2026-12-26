import type { ReceiptWithRelations } from "../types/receipt.types.js";
import { toMoneyString } from "../utils/money.js";
import {
  receiptTaggedDisplayAmounts,
  sumReceiptInvoiceAllocationAmounts,
} from "../utils/receipt-totals.js";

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
  cancelledAt: Date | null;
  allocations: ReceiptAllocationDetailDto[];
}

export function toReceiptDetailDto(receipt: ReceiptWithRelations): ReceiptDetailDto {
  const allocations: ReceiptAllocationDetailDto[] = (receipt.allocations ?? []).map((a) => ({
    id: a.id,
    invoiceId: a.invoice_id,
    amount: toMoneyString(a.amount),
    invoiceNumber: a.invoice?.invoice_number ?? null,
    createdAt: a.created_at,
  }));
  const allocSum = sumReceiptInvoiceAllocationAmounts(receipt.allocations ?? []);
  const { totalAmount, openingBalanceSettlementAmount, allocatedAmount, unallocatedAmount } =
    receiptTaggedDisplayAmounts({
      totalAmount: receipt.total_amount,
      invoiceAllocationsSum: allocSum,
      openingBalanceSettlementAmount: receipt.opening_balance_settlement_amount,
      cancelled: receipt.cancelled_at != null,
    });
  return {
    id: receipt.id,
    receiptNumber: receipt.receipt_number,
    financialYear: receipt.financial_year,
    partyId: receipt.party_id,
    partyName: receipt.party?.name ?? null,
    totalAmount: totalAmount,
    allocatedAmount,
    unallocatedAmount,
    openingBalanceSettlementAmount,
    paymentMethod: receipt.payment_method,
    referenceNumber: receipt.reference_number,
    notes: receipt.notes,
    receivedAt: receipt.received_at,
    createdAt: receipt.created_at,
    cancelledAt: receipt.cancelled_at,
    allocations,
  };
}

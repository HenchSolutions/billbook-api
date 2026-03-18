import { moneyAdd, moneySubtract, toMoneyString } from "../utils/money.js";

/** Shape returned from receiptService.getOwnedReceipt (relations loaded). */
export type ReceiptWithRelations = {
  id: number;
  receipt_number: string;
  financial_year: string;
  party_id: number;
  total_amount: string;
  payment_method: string;
  reference_number: string | null;
  notes: string | null;
  received_at: Date;
  created_at: Date;
  party?: { name: string | null } | null;
  allocations?: Array<{
    id: number;
    invoice_id: number;
    amount: string;
    created_at: Date;
    invoice?: { invoice_number: string } | null;
  }>;
};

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
  allocatedAmount: string;
  unallocatedAmount: string;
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
  return {
    id: receipt.id,
    receiptNumber: receipt.receipt_number,
    financialYear: receipt.financial_year,
    partyId: receipt.party_id,
    partyName: receipt.party?.name ?? null,
    totalAmount: total,
    allocatedAmount: allocSum,
    unallocatedAmount: moneySubtract(total, allocSum),
    paymentMethod: receipt.payment_method,
    referenceNumber: receipt.reference_number,
    notes: receipt.notes,
    receivedAt: receipt.received_at,
    createdAt: receipt.created_at,
    allocations,
  };
}

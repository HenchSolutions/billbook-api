/** Input row when creating or updating receipt allocations. */
export type ReceiptAllocationInput = { invoiceId: number; amount: string };

/** Shape returned from receiptService.getOwnedReceipt (relations loaded). */
export type ReceiptWithRelations = {
  id: number;
  receipt_number: string;
  financial_year: string;
  party_id: number;
  total_amount: string;
  opening_balance_settlement_amount?: string | null;
  payment_method: string;
  reference_number: string | null;
  notes: string | null;
  received_at: Date;
  created_at: Date;
  cancelled_at: Date | null;
  party?: { name: string | null } | null;
  allocations?: Array<{
    id: number;
    invoice_id: number;
    amount: string;
    created_at: Date;
    invoice?: { invoice_number: string } | null;
  }>;
};

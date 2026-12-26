export interface ReceiptRegisterRowDto {
  id: number;
  receiptNumber: string;
  financialYear: string;
  partyId: number;
  partyName: string;
  partyType: string;
  totalAmount: string;
  /** Sum of invoice allocations plus {@link openingBalanceSettlementAmount} (matches receipt list API). */
  allocatedAmount: string;
  unallocatedAmount: string;
  /** Portion tagged against customer debit opening (not allocated to an invoice). */
  openingBalanceSettlementAmount: string;
  paymentMethod: string;
  referenceNumber: string | null;
  notes: string | null;
  receivedAt: Date;
  createdAt: Date;
}

export interface ReceiptRegisterResponseDto {
  period: { startDate: string; endDate: string };
  limit: number;
  receipts: ReceiptRegisterRowDto[];
}

export interface InvoiceRegisterRowDto {
  id: number;
  invoiceNumber: string;
  financialYear: string | null;
  invoiceType: string;
  partyId: number;
  partyCode: string | null;
  partyName: string;
  partyType: string;
  invoiceDate: Date;
  dueDate: Date | null;
  status: string;
  subTotal: string;
  taxableAmount?: string | null;
  cgstAmount?: string | null;
  sgstAmount?: string | null;
  igstAmount?: string | null;
  totalTax: string | null;
  totalAmount: string;
  paidAmount: string;
  dueAmount: string;
  originalBillNumber?: string | null;
  partyConsigneeId: number | null;
  consigneeName: string | null;
  consigneePhone: string | null;
  consigneeEmail: string | null;
  consigneeAddress: string | null;
  consigneeCity: string | null;
  consigneeState: string | null;
  consigneePostalCode: string | null;
  createdAt: Date;
}

export interface InvoiceRegisterResponseDto {
  period: { startDate: string; endDate: string };
  limit: number;
  invoices: InvoiceRegisterRowDto[];
}

export interface DebtRegisterRowDto {
  partyId: number;
  partyName: string;
  type: string;
  openingBalance: string;
  totalInvoiced: string;
  totalPaid: string;
  totalCredited: string;
  /** Amount the party owes the business (receivable). */
  outstanding: string;
}

export interface DebtRegisterResponseDto {
  limit: number;
  parties: DebtRegisterRowDto[];
  summary: {
    debtorCount: number;
    totalReceivable: string;
  };
}

export interface PayoutRegisterRowDto {
  id: number;
  paymentNumber: string | null;
  financialYear: string | null;
  paymentCategory: string;
  amount: string;
  paymentMethod: string;
  referenceNumber: string | null;
  notes: string | null;
  partyId: number | null;
  partyName: string | null;
  invoiceId: number | null;
  payeeName: string | null;
  expenseCategory: string | null;
  paidAt: Date;
  createdAt: Date;
}

export interface PayoutRegisterResponseDto {
  period: { startDate: string; endDate: string };
  limit: number;
  payouts: PayoutRegisterRowDto[];
}

export interface PayablesRegisterRowDto {
  partyId: number;
  partyName: string;
  type: string;
  openingBalance: string;
  totalInvoiced: string;
  totalPaid: string;
  totalCredited: string;
  /** Amount the business owes the party (payable), positive. */
  payableAmount: string;
}

export interface PayablesRegisterResponseDto {
  limit: number;
  parties: PayablesRegisterRowDto[];
  summary: {
    creditorCount: number;
    totalPayable: string;
  };
}

export type AgingBucketKey = "CURRENT" | "DAYS_1_30" | "DAYS_31_60" | "DAYS_61_90" | "DAYS_91_PLUS";

export interface ReceivablesAgingLineDto {
  invoiceId: number;
  invoiceNumber: string;
  invoiceType: string;
  partyId: number;
  partyCode: string | null;
  partyName: string;
  invoiceDate: string;
  dueDate: string | null;
  totalAmount: string;
  paidAmount: string;
  dueAmount: string;
  daysPastDue: number;
  agingBucket: AgingBucketKey;
}

export interface ReceivablesAgingResponseDto {
  /** Anchor date used for bucket boundaries (calendar day). */
  asOf: string;
  limit: number;
  lines: ReceivablesAgingLineDto[];
  summary: {
    current: string;
    days1to30: string;
    days31to60: string;
    days61to90: string;
    days91plus: string;
    totalDue: string;
  };
}

export interface CreditNoteRegisterRowDto {
  id: number;
  creditNoteNumber: string;
  amount: string;
  reason: string | null;
  status: string;
  affectsInventory: boolean;
  invoiceId: number;
  invoiceNumber: string;
  partyId: number;
  partyName: string;
  partyCode: string | null;
  createdAt: Date;
}

export interface CreditNoteRegisterResponseDto {
  period: { startDate: string; endDate: string };
  limit: number;
  creditNotes: CreditNoteRegisterRowDto[];
}

export interface DashboardResponseDto {
  /** "monthly" = current calendar month, "overall" = all-time, null = explicit date range. */
  filter: "monthly" | "overall" | null;
  /** null for both dates when filter=overall. */
  period: { startDate: string | null; endDate: string | null };
  receipts: { count: number; totalAmount: string };
  /** `salesAmount` and `purchaseAmount` are net of returns. */
  invoices: {
    count: number;
    totalAmount: string;
    salesAmount: string;
    purchaseAmount: string;
  };
  payouts: { count: number; totalAmount: string };
  /** Point-in-time from party ledger: sum of positive running balances. */
  debt: { totalReceivable: string; debtorCount: number };
  /** Point-in-time from party ledger: sum of absolute negative balances (what we owe). */
  payables: { totalPayable: string; creditorCount: number };
}

export interface TransactionRegisterRowDto {
  id: number;
  kind: string;
  amount: string;
  partyId: number | null;
  partyName: string | null;
  referenceType: string | null;
  referenceId: number | null;
  invoiceType: string | null;
  invoiceNumber: string | null;
  paymentCategory: string | null;
  paymentMethod: string | null;
  referenceNumber: string | null;
  notes: string | null;
  payeeName: string | null;
  expenseCategory: string | null;
  partyLedgerEntryId: number | null;
  createdAt: Date;
}

/** Cross-tenant `business_transactions` rows (admin console). */
export interface AdminPlatformTransactionRowDto extends TransactionRegisterRowDto {
  businessId: number;
  businessName: string;
  organizationCode: string | null;
}

export interface AdminPlatformTransactionsResponseDto {
  period: { startDate: string; endDate: string };
  limit: number;
  offset: number;
  total: number;
  transactions: AdminPlatformTransactionRowDto[];
}

export interface InvoicePdfBusiness {
  name: string;
  /** From profile / extra_details; empty when unset — use for footer website line. */
  website?: string | null;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  street?: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  signatureUrl?: string | null;
  logoUrl?: string | null;
}

export interface InvoicePdfParty {
  name: string;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

export interface InvoicePdfItem {
  name: string;
  batchLabel?: string | null;
  hsnCode?: string | null;
  sacCode?: string | null;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  discountAmount: string;
  /** Line taxable value (pre-GST); same as stored `line_total`. */
  taxableAmount: string;
  taxAmount: string;
  /** Line amount including GST (taxable + tax). */
  lineTotal: string;
  taxTotal?: string;
}

/** Printed on SALE_INVOICE PDF for customer remittance (saved account or legacy profile bank fields). */
export interface InvoicePdfPaymentBankDetails {
  label?: string | null;
  accountHolderName: string;
  bankAccountNumber: string;
  bankName?: string | null;
  branchName?: string | null;
  ifscCode?: string | null;
  bankCity?: string | null;
  bankState?: string | null;
}

export interface InvoicePdfData {
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate?: Date | null;
  originalBillNumber?: string | null;
  originalBillDate?: Date | null;
  paymentTermsDays?: number | null;
  /** Returns only: the bill being returned against. */
  sourceInvoice?: { number: string; date: Date } | null;
  invoiceType?: string | null;
  partyCardTitle?: string;
  business: InvoicePdfBusiness;
  party: InvoicePdfParty;
  shippingParty?: InvoicePdfParty | null;
  items: InvoicePdfItem[];
  /** Sum of line taxable values (after line-level discounts, before invoice-level discount). */
  lineItemsTaxableSum: string;
  /** Taxable value after all discounts (matches `invoices.sub_total`); GST is added on top. */
  subTotal: string;
  /** Rupee value of invoice-level % discount (computed from `lineItemsTaxableSum` × `discountPercent`). */
  invoiceDiscountPercentAmount: string;
  /** True when document has invoice-level % or fixed discount (footer breakdown). */
  hasInvoiceLevelDiscount: boolean;
  discountAmount: string | null;
  discountPercent: string | null;
  roundOffAmount?: string | null;
  totalTax: string | null;
  taxSummary?: {
    cgst: { rate: string; amount: string };
    sgst: { rate: string; amount: string };
    igst: { rate: string; amount: string };
  };
  totalAmount: string;
  paidAmount: string | null;
  balanceDue: string;
  isPaid?: boolean;
  notes?: string | null;
  paymentBankDetails?: InvoicePdfPaymentBankDetails | null;
}

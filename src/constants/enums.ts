export const INVOICE_TYPES = [
  "SALE_INVOICE",
  "SALE_RETURN",
  "PURCHASE_INVOICE",
  "PURCHASE_RETURN",
] as const;

export type InvoiceType = (typeof INVOICE_TYPES)[number];

export const INVOICE_STATUSES = ["DRAFT", "FINAL", "CANCELLED"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PAYMENT_METHODS = ["CASH", "CHEQUE", "UPI", "BANK_TRANSFER", "CARD"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** Outbound: refunds for sale returns, supplier/other party payouts, internal expenses. */
export const OUTBOUND_PAYMENT_CATEGORIES = [
  "SALE_RETURN_REFUND",
  "PARTY_PAYMENT",
  "EXPENSE",
] as const;
export type OutboundPaymentCategory = (typeof OUTBOUND_PAYMENT_CATEGORIES)[number];

export const INVOICE_COMMUNICATION_CHANNELS = ["EMAIL", "WHATSAPP", "SMS", "MANUAL"] as const;
export type InvoiceCommunicationChannel = (typeof INVOICE_COMMUNICATION_CHANNELS)[number];

export const INVOICE_COMMUNICATION_ACTIONS = ["SENT", "REMINDER"] as const;
export type InvoiceCommunicationAction = (typeof INVOICE_COMMUNICATION_ACTIONS)[number];

export const ITEM_TYPES = ["STOCK", "SERVICE"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const PARTY_TYPES = ["CUSTOMER", "SUPPLIER"] as const;
export type PartyType = (typeof PARTY_TYPES)[number];

export const BUSINESS_TAX_TYPES = ["GST", "NON_GST"] as const;
export type BusinessTaxType = (typeof BUSINESS_TAX_TYPES)[number];

export const ITEM_TAX_TYPES = ["GST", "OTHER"] as const;
export type ItemTaxType = (typeof ITEM_TAX_TYPES)[number];

export const REPORT_FORMATS = ["json", "pdf"] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export const PARTY_LEDGER_ENTRY_TYPES = [
  "OPENING_BALANCE",
  "INVOICE",
  "PAYMENT",
  "CREDIT_NOTE",
] as const;
export type PartyLedgerEntryType = (typeof PARTY_LEDGER_ENTRY_TYPES)[number];

/** Unified business transaction register (`business_transactions.kind`). */
export const BUSINESS_TRANSACTION_KINDS = [
  "OPENING_BALANCE",
  "OPENING_BALANCE_ADJUSTMENT",
  "SALE_INVOICE",
  "PURCHASE_INVOICE",
  "SALE_RETURN",
  "PURCHASE_RETURN",
  "RECEIPT",
  "OUTBOUND_PAYMENT",
  "CREDIT_NOTE",
  "EXPENSE",
  "INVOICE_OTHER",
  "PAYMENT_OTHER",
] as const;
export type BusinessTransactionKind = (typeof BUSINESS_TRANSACTION_KINDS)[number];

export const USER_ROLES = ["OWNER", "STAFF", "ADMIN"] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const STOCK_MOVEMENT_TYPES = [
  "SALE",
  "PURCHASE",
  "ADJUSTMENT",
  "RETURN",
  "PURCHASE_RETURN",
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

/** How a stock batch row was created (immutable after insert). */
export const STOCK_ENTRY_SOURCES = ["ADD_STOCK", "PURCHASE_INVOICE"] as const;
export type StockEntrySource = (typeof STOCK_ENTRY_SOURCES)[number];

export const PARTY_OUTSTANDING_STATUSES = ["PAID", "PARTIAL", "UNPAID"] as const;
export type PartyOutstandingStatus = (typeof PARTY_OUTSTANDING_STATUSES)[number];

export const PDF_ONLY_FORMAT = ["pdf"] as const;

import type { InvoiceCommunicationAction, InvoiceStatus, InvoiceType } from "./enums.js";

export const INVOICE_TYPE_SALE_INVOICE: InvoiceType = "SALE_INVOICE";
export const INVOICE_TYPE_SALE_RETURN: InvoiceType = "SALE_RETURN";
export const INVOICE_TYPE_PURCHASE_INVOICE: InvoiceType = "PURCHASE_INVOICE";
export const INVOICE_TYPE_PURCHASE_RETURN: InvoiceType = "PURCHASE_RETURN";

/** Sale-side documents only: used for revenue and the business sales dashboard (excludes purchase bills). */
export const INVOICE_TYPES_SALES_DASHBOARD: readonly InvoiceType[] = [
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
];

export const INVOICE_TYPES_PURCHASE_DASHBOARD: readonly InvoiceType[] = [
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
];

/** Purchase documents: vendor bill copy — lines may omit catalog item / stock entry. */
export function isPurchaseDocumentInvoiceType(t: string): boolean {
  return t === INVOICE_TYPE_PURCHASE_INVOICE || t === INVOICE_TYPE_PURCHASE_RETURN;
}

export const INVOICE_STATUS_DRAFT: InvoiceStatus = "DRAFT";
export const INVOICE_STATUS_FINAL: InvoiceStatus = "FINAL";
export const INVOICE_STATUS_CANCELLED: InvoiceStatus = "CANCELLED";

export const INVOICE_COMMUNICATION_ACTION_SENT: InvoiceCommunicationAction = "SENT";
export const INVOICE_COMMUNICATION_ACTION_REMINDER: InvoiceCommunicationAction = "REMINDER";

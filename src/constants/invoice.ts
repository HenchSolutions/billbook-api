import type { InvoiceCommunicationAction, InvoiceStatus, InvoiceType } from "./enums.js";

// Invoice defaults and commonly reused named values.
export const INVOICE_TYPE_SALE_INVOICE: InvoiceType = "SALE_INVOICE";
export const INVOICE_TYPE_SALE_RETURN: InvoiceType = "SALE_RETURN";

export const INVOICE_STATUS_DRAFT: InvoiceStatus = "DRAFT";
export const INVOICE_STATUS_FINAL: InvoiceStatus = "FINAL";
export const INVOICE_STATUS_CANCELLED: InvoiceStatus = "CANCELLED";

export const INVOICE_COMMUNICATION_ACTION_SENT: InvoiceCommunicationAction = "SENT";
export const INVOICE_COMMUNICATION_ACTION_REMINDER: InvoiceCommunicationAction = "REMINDER";

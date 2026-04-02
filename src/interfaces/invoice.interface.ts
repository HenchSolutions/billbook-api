/**
 * One invoice line — same JSON shape for sale and purchase.
 * Sale: `stockEntryId` required. Purchase: do not send `stockEntryId` (unsupported until stock-from-purchase); send `itemName` + `unitPrice`.
 */
export interface ICreateInvoiceItem {
  /** Sale invoices only. Must not be set on purchase (validated). */
  stockEntryId?: number;
  quantity: string;
  unitPrice?: string;
  discountPercent?: string;
  itemName?: string;
  hsnCode?: string;
  sacCode?: string;
  isTaxable?: boolean;
  cgstRate?: string;
  sgstRate?: string;
  igstRate?: string;
}

export interface ITaxBreakdown {
  cgstRate: string;
  sgstRate: string;
  igstRate: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
}

export interface IInvoiceLineItem {
  item: { id: number; name: string; hsn_code: string | null; sac_code: string | null };
  stockEntryId: number;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  discountAmount: string;
  lineTotal: string;
  tax: ITaxBreakdown;
}

/** Normalized line ready for `invoice_items` insert (sale or purchase). */
export interface IPersistedInvoiceLineDraft {
  itemId: number | null;
  stockEntryId: number | null;
  lineDescription: string | null;
  lineHsnCode: string | null;
  lineSacCode: string | null;
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  discountAmount: string;
  lineTotal: string;
  tax: ITaxBreakdown;
}

export interface IInvoiceListFilters {
  status?: string;
  invoiceType?: string;
  partyId?: number;
  search?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}

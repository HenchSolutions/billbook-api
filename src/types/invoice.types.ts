/**
 * One invoice line — same JSON shape for sale and purchase.
 * Sale: `stockEntryId` required. Purchase invoice: `itemName` + `unitPrice` (no `stockEntryId`). Purchase return may send `sourceInvoiceItemId` / `stockEntryId` when linking to source bill.
 */
export interface ICreateInvoiceItem {
  /** Sale invoices: required (except as noted). PURCHASE_RETURN: optional, must match source batch when using source link. */
  stockEntryId?: number;
  /** SALE_RETURN / PURCHASE_RETURN: id of the original `invoice_items` row when using `sourceInvoiceId`. */
  sourceInvoiceItemId?: number;
  /** Purchase lines: optional catalog item link (used when finalizing to create stock batches). */
  itemId?: number;
  quantity: string;
  unitPrice?: string;
  /** Purchase lines: optional per-unit list/selling price excl. line GST (drives batch selling_price on finalize). */
  sellingPrice?: string;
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
  /** SALE_RETURN: original sale line id when `sourceInvoiceId` is set on the document. */
  sourceInvoiceItemId: number | null;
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
  /** Purchase lines: stored for audit; used on finalize for stock batch selling_price. */
  sellingPrice: string | null;
  /** SALE_RETURN: original sale `invoice_items.id` when linked to a source invoice. */
  sourceInvoiceItemId: number | null;
  discountPercent: string;
  discountAmount: string;
  lineTotal: string;
  tax: ITaxBreakdown;
}

export interface IInvoiceListFilters {
  status?: string;
  invoiceType?: string;
  /** When set (e.g. STAFF with subset of invoice lanes), restrict list to these `invoice_type` values. */
  invoiceTypesIn?: readonly string[];
  partyId?: number;
  search?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}

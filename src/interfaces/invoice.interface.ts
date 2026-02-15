export interface ICreateInvoiceItem {
  productId: number;
  /** String decimal — no transforms applied. All math via money utility. */
  quantity: string;
  unitPrice: string;
  /** String decimal "0"-"100" — discount percentage per line item. */
  discountPercent: string;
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
  product: { id: number; name: string; hsn_code: string | null; sac_code: string | null };
  quantity: string;
  unitPrice: string;
  discountPercent: string;
  discountAmount: string;
  lineTotal: string;
  tax: ITaxBreakdown;
}

export interface IInvoiceListFilters {
  status?: string;
  startDate?: string;
  endDate?: string;
  limit?: number;
  offset?: number;
}

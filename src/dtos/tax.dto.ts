export interface GSTMonthlyBreakdownDto {
  month: string;
  cgst: string;
  sgst: string;
  igst: string;
  totalTax: string;
  totalAmount: string;
  invoiceCount: number;
}

/** GST paid on purchases, net of purchase returns. */
export interface GSTInputDto {
  monthlyBreakdown: GSTMonthlyBreakdownDto[];
  totalCgst: string;
  totalSgst: string;
  totalIgst: string;
}

export interface GSTSummaryResponseDto {
  period: { startDate: string; endDate: string };
  /** Output tax: GST charged on sales, net of sale returns. */
  monthlyBreakdown: GSTMonthlyBreakdownDto[];
  totalCgst: string;
  totalSgst: string;
  totalIgst: string;
  input: GSTInputDto;
}

/** Amounts on return documents are negative. */
export interface ItemizedTaxItemDto {
  invoiceId: number;
  invoiceNumber: string;
  invoiceType: string;
  partyName: string | null;
  partyGstin: string | null;
  invoiceDate: Date | string;
  taxableAmount: string;
  cgstAmount: string;
  sgstAmount: string;
  igstAmount: string;
  totalTax: string;
  totalAmount: string;
}

export interface ItemizedTaxReportResponseDto {
  invoices: ItemizedTaxItemDto[];
  count: number;
}

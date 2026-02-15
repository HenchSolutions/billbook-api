// Tax Response DTOs

export interface GSTMonthlyBreakdownDto {
  month: unknown;
  cgst: number;
  sgst: number;
  igst: number;
  totalTax: number;
  totalAmount: number;
  invoiceCount: number;
}

export interface GSTSummaryResponseDto {
  period: { startDate: string; endDate: string };
  monthlyBreakdown: GSTMonthlyBreakdownDto[];
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
}

export interface ItemizedTaxItemDto {
  invoiceId: number;
  invoiceNumber: string;
  invoiceDate: Date | string;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
  totalAmount: number;
}

export interface ItemizedTaxReportResponseDto {
  invoices: ItemizedTaxItemDto[];
  count: number;
}

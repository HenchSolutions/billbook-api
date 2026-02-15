// Tax Response DTOs
// WHY: All money/tax fields are strings — Rule 1 requires money to leave the API as strings.

export interface GSTMonthlyBreakdownDto {
  month: unknown;
  cgst: string;
  sgst: string;
  igst: string;
  totalTax: string;
  totalAmount: string;
  invoiceCount: number;
}

export interface GSTSummaryResponseDto {
  period: { startDate: string; endDate: string };
  monthlyBreakdown: GSTMonthlyBreakdownDto[];
  totalCgst: string;
  totalSgst: string;
  totalIgst: string;
}

export interface ItemizedTaxItemDto {
  invoiceId: number;
  invoiceNumber: string;
  invoiceDate: Date | string;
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

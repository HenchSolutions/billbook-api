// Reporting Response DTOs
// WHY: All money fields are strings — Rule 1 requires money to leave the API as strings.

export interface SalesReportItemDto {
  date: Date | string;
  invoiceNumber: string;
  partyName: string;
  totalAmount: string;
  totalTax: string;
  paidAmount: string;
  outstanding: string;
  status: string;
}

export interface SalesReportResponseDto {
  period: { startDate: string; endDate: string };
  sales: SalesReportItemDto[];
  summary: {
    totalInvoices: number;
    totalAmount: string;
    totalTax: string;
    totalPaid: string;
    totalOutstanding: string;
  };
}

export interface PartyOutstandingItemDto {
  partyId: number;
  partyName: string;
  type: string;
  totalInvoiced: string;
  totalPaid: string;
  outstanding: string;
}

export interface PartyOutstandingReportResponseDto {
  parties: PartyOutstandingItemDto[];
  summary: {
    totalParties: number;
    totalInvoiced: string;
    totalPaid: string;
    totalOutstanding: string;
  };
}

export interface ProductSalesItemDto {
  productId: number;
  productName: string;
  unit: string;
  totalQuantity: string;
  totalAmount: string;
  avgPrice: string;
}

export interface ProductSalesReportResponseDto {
  period: { startDate: string; endDate: string };
  products: ProductSalesItemDto[];
  summary: {
    totalProducts: number;
    totalQuantity: string;
    totalAmount: string;
  };
}

// Reporting Response DTOs

export interface SalesReportItemDto {
  date: Date | string;
  invoiceNumber: string;
  partyName: string;
  totalAmount: number;
  totalTax: number;
  paidAmount: number;
  outstanding: number;
  status: string;
}

export interface SalesReportResponseDto {
  period: { startDate: string; endDate: string };
  sales: SalesReportItemDto[];
  summary: {
    totalInvoices: number;
    totalAmount: number;
    totalTax: number;
    totalPaid: number;
    totalOutstanding: number;
  };
}

export interface PartyOutstandingItemDto {
  partyId: number;
  partyName: string;
  type: string;
  totalInvoiced: number;
  totalPaid: number;
  outstanding: number;
}

export interface PartyOutstandingReportResponseDto {
  parties: PartyOutstandingItemDto[];
  summary: {
    totalParties: number;
    totalInvoiced: number;
    totalPaid: number;
    totalOutstanding: number;
  };
}

export interface ProductSalesItemDto {
  productId: number;
  productName: string;
  unit: string;
  totalQuantity: number;
  totalAmount: number;
  avgPrice: number;
}

export interface ProductSalesReportResponseDto {
  period: { startDate: string; endDate: string };
  products: ProductSalesItemDto[];
  summary: {
    totalProducts: number;
    totalQuantity: number;
    totalAmount: number;
  };
}

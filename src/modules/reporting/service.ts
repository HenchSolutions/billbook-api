import { ApiError, ErrorCode } from "../../constants";
import type {
  SalesReportResponseDto,
  PartyOutstandingReportResponseDto,
  ProductSalesReportResponseDto,
} from "../../dtos";
import { reportingRepository } from "./repository";

export class ReportingService {
  async getSalesReport(
    businessId: number,
    startDate: string,
    endDate: string
  ): Promise<SalesReportResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start > end) {
      throw new ApiError(400, "Start date cannot be after end date", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const sales = await reportingRepository.getSalesReport(businessId, start, end);

    const totalAmount = sales.reduce((sum, s) => sum + Number(s.totalAmount), 0);
    const totalTax = sales.reduce((sum, s) => sum + Number(s.totalTax), 0);
    const totalPaid = sales.reduce((sum, s) => sum + Number(s.paidAmount), 0);

    return {
      period: { startDate, endDate },
      sales: sales.map((s) => ({
        date: s.date,
        invoiceNumber: s.invoiceNumber,
        partyName: s.partyName,
        totalAmount: Number(s.totalAmount),
        totalTax: Number(s.totalTax),
        paidAmount: Number(s.paidAmount),
        outstanding: Number(s.totalAmount) - Number(s.paidAmount),
        status: s.status,
      })),
      summary: {
        totalInvoices: sales.length,
        totalAmount,
        totalTax,
        totalPaid,
        totalOutstanding: totalAmount - totalPaid,
      },
    };
  }

  async getPartyOutstandingReport(businessId: number): Promise<PartyOutstandingReportResponseDto> {
    const report = await reportingRepository.getPartyOutstandingReport(businessId);

    const totalOutstanding = report.reduce((sum, r) => sum + Number(r.outstanding || 0), 0);

    return {
      parties: report
        .filter((r) => Number(r.outstanding) !== 0)
        .map((r) => ({
          partyId: r.partyId,
          partyName: r.partyName,
          type: r.type,
          totalInvoiced: Number(r.totalInvoiced),
          totalPaid: Number(r.totalPaid),
          outstanding: Number(r.outstanding),
        }))
        .sort((a, b) => b.outstanding - a.outstanding),
      summary: {
        totalParties: report.length,
        totalInvoiced: report.reduce((sum, r) => sum + Number(r.totalInvoiced), 0),
        totalPaid: report.reduce((sum, r) => sum + Number(r.totalPaid), 0),
        totalOutstanding,
      },
    };
  }

  async getProductSalesReport(
    businessId: number,
    startDate: string,
    endDate: string
  ): Promise<ProductSalesReportResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start > end) {
      throw new ApiError(400, "Start date cannot be after end date", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const sales = await reportingRepository.getProductSalesReport(businessId, start, end);

    return {
      period: { startDate, endDate },
      products: sales.map((s) => ({
        productId: s.productId,
        productName: s.productName,
        unit: s.unit,
        totalQuantity: Number(s.totalQuantity),
        totalAmount: Number(s.totalAmount),
        avgPrice: Number(s.avgPrice),
      })),
      summary: {
        totalProducts: sales.length,
        totalQuantity: sales.reduce((sum, s) => sum + Number(s.totalQuantity), 0),
        totalAmount: sales.reduce((sum, s) => sum + Number(s.totalAmount), 0),
      },
    };
  }
}

export const reportingService = new ReportingService();

import { ApiError, ErrorCode } from "../../constants";
import type {
  GSTSummaryResponseDto,
  GSTMonthlyBreakdownDto,
  ItemizedTaxReportResponseDto,
  ItemizedTaxItemDto,
} from "../../dtos";
import { taxRepository } from "./repository";

export class TaxService {
  async getGSTSummary(
    businessId: number,
    startDate: string,
    endDate: string
  ): Promise<GSTSummaryResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start > end) {
      throw new ApiError(400, "Start date cannot be after end date", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const gstData = await taxRepository.getGSTSummary(businessId, start, end);

    const monthlyBreakdown: GSTMonthlyBreakdownDto[] = gstData.map((row) => ({
      month: row.month,
      cgst: Number(row.cgst),
      sgst: Number(row.sgst),
      igst: Number(row.igst),
      totalTax: Number(row.totalTax),
      totalAmount: Number(row.totalAmount),
      invoiceCount: Number(row.invoiceCount),
    }));

    return {
      period: { startDate, endDate },
      monthlyBreakdown,
      totalCgst: monthlyBreakdown.reduce((sum, r) => sum + r.cgst, 0),
      totalSgst: monthlyBreakdown.reduce((sum, r) => sum + r.sgst, 0),
      totalIgst: monthlyBreakdown.reduce((sum, r) => sum + r.igst, 0),
    };
  }

  async getItemizedTaxReport(
    businessId: number,
    startDate: string,
    endDate: string
  ): Promise<ItemizedTaxReportResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);

    if (start > end) {
      throw new ApiError(400, "Start date cannot be after end date", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const items = await taxRepository.getItemizedTaxBreakdown(businessId, start, end);

    const invoices: ItemizedTaxItemDto[] = items.map((item) => ({
      invoiceId: item.invoiceId,
      invoiceNumber: item.invoiceNumber,
      invoiceDate: item.invoiceDate,
      cgstAmount: Number(item.cgstAmount),
      sgstAmount: Number(item.sgstAmount),
      igstAmount: Number(item.igstAmount),
      totalTax: Number(item.totalTax),
      totalAmount: Number(item.totalAmount),
    }));

    return {
      invoices,
      count: invoices.length,
    };
  }
}

export const taxService = new TaxService();

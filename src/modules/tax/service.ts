import { ApiError, ErrorCode } from "../../constants/index.js";
import type {
  GSTSummaryResponseDto,
  GSTMonthlyBreakdownDto,
  ItemizedTaxReportResponseDto,
  ItemizedTaxItemDto,
} from "../../dtos/index.js";
import { moneySum, toMoneyString } from "../../utils/money.js";
import { taxRepository } from "./repository.js";

export class TaxService {
  async getGSTSummary(
    businessId: number,
    startDate: string,
    endDate: string
  ): Promise<GSTSummaryResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);

    // WHY: Zod DateRangeSchema already validates, but keep guard for internal callers
    if (start > end) {
      throw new ApiError(400, "Start date cannot be after end date", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const gstData = await taxRepository.getGSTSummary(businessId, start, end);

    const monthlyBreakdown: GSTMonthlyBreakdownDto[] = gstData.map((row) => ({
      month:
        typeof row.month === "string"
          ? row.month
          : row.month instanceof Date
            ? row.month.toISOString().slice(0, 7)
            : String(row.month),
      cgst: toMoneyString(row.cgst as string | null),
      sgst: toMoneyString(row.sgst as string | null),
      igst: toMoneyString(row.igst as string | null),
      totalTax: toMoneyString(row.totalTax as string | null),
      totalAmount: toMoneyString(row.totalAmount as string | null),
      invoiceCount: Number(row.invoiceCount),
    }));

    return {
      period: { startDate, endDate },
      monthlyBreakdown,
      totalCgst: moneySum(monthlyBreakdown.map((r) => r.cgst)),
      totalSgst: moneySum(monthlyBreakdown.map((r) => r.sgst)),
      totalIgst: moneySum(monthlyBreakdown.map((r) => r.igst)),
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
      cgstAmount: toMoneyString(item.cgstAmount),
      sgstAmount: toMoneyString(item.sgstAmount),
      igstAmount: toMoneyString(item.igstAmount),
      totalTax: toMoneyString(item.totalTax),
      totalAmount: toMoneyString(item.totalAmount),
    }));

    return {
      invoices,
      count: invoices.length,
    };
  }
}

export const taxService = new TaxService();

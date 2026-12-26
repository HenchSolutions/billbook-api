import { ApiError, ErrorCode } from "../../constants/index.js";
import type {
  GSTInputDto,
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

    if (start > end) {
      throw new ApiError(400, "Start date cannot be after end date", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const [output, input] = await Promise.all([
      this.getGSTSide(businessId, start, end, "OUTPUT"),
      this.getGSTSide(businessId, start, end, "INPUT"),
    ]);

    return { period: { startDate, endDate }, ...output, input };
  }

  private async getGSTSide(
    businessId: number,
    start: Date,
    end: Date,
    side: "OUTPUT" | "INPUT"
  ): Promise<GSTInputDto> {
    const gstData = await taxRepository.getGSTSummary(businessId, start, end, side);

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
      invoiceType: item.invoiceType,
      partyName: item.partyName,
      partyGstin: item.partyGstin,
      invoiceDate: item.invoiceDate,
      taxableAmount: toMoneyString(item.taxableAmount),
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

import { ApiError, ErrorCode } from "../../constants/index.js";
import type {
  SalesReportResponseDto,
  PartyOutstandingReportResponseDto,
  ProductSalesReportResponseDto,
} from "../../dtos/index.js";
import { moneySubtract, moneySum, moneyCompare, toMoneyString } from "../../utils/money.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { reportingRepository } from "./repository.js";

export class ReportingService {
  async getSalesReport(
    businessId: number,
    startDate: string,
    endDate: string
  ): Promise<SalesReportResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);

    // WHY: Zod DateRangeSchema already validates start <= end and max 12-month range,
    // but keep a service-level guard for internal callers.
    if (start > end) {
      throw new ApiError(400, "Start date cannot be after end date", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const sales = await reportingRepository.getSalesReport(businessId, start, end);

    const salesItems = sales.map((s) => {
      const totalAmount = toMoneyString(s.totalAmount);
      const paidAmount = toMoneyString(s.paidAmount);
      return {
        date: s.date,
        invoiceNumber: s.invoiceNumber,
        partyName: s.partyName,
        totalAmount,
        totalTax: toMoneyString(s.totalTax),
        paidAmount,
        outstanding: moneySubtract(totalAmount, paidAmount),
        status: s.status,
      };
    });

    const totalAmount = moneySum(salesItems.map((s) => s.totalAmount));
    const totalTax = moneySum(salesItems.map((s) => s.totalTax));
    const totalPaid = moneySum(salesItems.map((s) => s.paidAmount));

    return {
      period: { startDate, endDate },
      sales: salesItems,
      summary: {
        totalInvoices: sales.length,
        totalAmount,
        totalTax,
        totalPaid,
        totalOutstanding: moneySubtract(totalAmount, totalPaid),
      },
    };
  }

  /**
   * Party outstanding report — uses the party ledger abstraction to derive
   * correct outstanding balances that account for:
   *   opening_balance + invoices - payments - credit_notes
   *
   * This replaces the previous naive query that only subtracted payments from
   * invoice totals, ignoring opening balances and credit notes.
   */
  async getPartyOutstandingReport(businessId: number): Promise<PartyOutstandingReportResponseDto> {
    const summaries = await partyLedgerService.getAllPartyLedgerSummaries(businessId);

    const totalOutstanding = moneySum(summaries.map((s) => s.outstanding));

    return {
      parties: summaries
        .filter((s) => moneyCompare(s.outstanding, "0") !== 0)
        .map((s) => ({
          partyId: s.partyId,
          partyName: s.partyName,
          type: s.partyType,
          totalInvoiced: s.totalInvoiced,
          totalPaid: s.totalPaid,
          outstanding: s.outstanding,
        }))
        // WHY: Sort descending by outstanding — highest debtors first
        .sort((a, b) => moneyCompare(b.outstanding, a.outstanding)),
      summary: {
        totalParties: summaries.length,
        totalInvoiced: moneySum(summaries.map((s) => s.totalInvoiced)),
        totalPaid: moneySum(summaries.map((s) => s.totalPaid)),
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

    const productItems = sales.map((s) => ({
      productId: s.productId,
      productName: s.productName,
      unit: s.unit,
      totalQuantity: toMoneyString(s.totalQuantity as string | null),
      totalAmount: toMoneyString(s.totalAmount as string | null),
      avgPrice: toMoneyString(s.avgPrice as string | null),
    }));

    return {
      period: { startDate, endDate },
      products: productItems,
      summary: {
        totalProducts: sales.length,
        totalQuantity: moneySum(productItems.map((s) => s.totalQuantity)),
        totalAmount: moneySum(productItems.map((s) => s.totalAmount)),
      },
    };
  }
}

export const reportingService = new ReportingService();

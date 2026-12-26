import type { InvoiceType } from "../../constants/enums.js";
import { ApiError, ErrorCode } from "../../constants/index.js";
import type {
  AgingBucketKey,
  CreditNoteRegisterResponseDto,
  DashboardResponseDto,
  DebtRegisterResponseDto,
  InvoiceRegisterResponseDto,
  PayablesRegisterResponseDto,
  PayoutRegisterResponseDto,
  ReceiptRegisterResponseDto,
  ReceivablesAgingResponseDto,
} from "../../dtos/index.js";
import {
  moneyAdd,
  moneyCompare,
  moneyNegate,
  moneySubtract,
  moneySum,
  toMoneyString,
} from "../../utils/money.js";
import { receiptTaggedDisplayAmounts } from "../../utils/receipt-totals.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { reportingRepository } from "./repository.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfCalendarDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function parseDateOnly(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function isoDateOnly(d: Date): string {
  const y = d.getFullYear();
  const mo = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${mo}-${day}`;
}

function computeAgingBucket(
  invoiceDate: Date,
  dueDate: Date | null,
  asOf: Date
): { daysPastDue: number; agingBucket: AgingBucketKey } {
  const anchor = startOfCalendarDay(dueDate ?? invoiceDate);
  const today = startOfCalendarDay(asOf);
  if (anchor >= today) {
    return { daysPastDue: 0, agingBucket: "CURRENT" };
  }
  const daysPastDue = Math.floor((today.getTime() - anchor.getTime()) / DAY_MS);
  if (daysPastDue <= 30) return { daysPastDue, agingBucket: "DAYS_1_30" };
  if (daysPastDue <= 60) return { daysPastDue, agingBucket: "DAYS_31_60" };
  if (daysPastDue <= 90) return { daysPastDue, agingBucket: "DAYS_61_90" };
  return { daysPastDue, agingBucket: "DAYS_91_PLUS" };
}

export class ReportingService {
  async getReceiptRegister(
    businessId: number,
    startDate: string,
    endDate: string,
    limit: number
  ): Promise<ReceiptRegisterResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const rows = await reportingRepository.getReceiptRegister(businessId, start, end, limit);

    const receipts = rows.map((r) => {
      const invoiceAlloc = toMoneyString(r.invoiceAllocatedAmount as unknown as string);
      const { totalAmount, openingBalanceSettlementAmount, allocatedAmount, unallocatedAmount } =
        receiptTaggedDisplayAmounts({
          totalAmount: r.totalAmount,
          invoiceAllocationsSum: invoiceAlloc,
          openingBalanceSettlementAmount: r.openingBalanceSettlementAmount,
        });
      return {
        id: r.id,
        receiptNumber: r.receiptNumber,
        financialYear: r.financialYear,
        partyId: r.partyId,
        partyName: r.partyName,
        partyType: r.partyType,
        totalAmount,
        allocatedAmount,
        unallocatedAmount,
        openingBalanceSettlementAmount,
        paymentMethod: r.paymentMethod,
        referenceNumber: r.referenceNumber,
        notes: r.notes,
        receivedAt: r.receivedAt,
        createdAt: r.createdAt,
      };
    });

    return { period: { startDate, endDate }, limit, receipts };
  }

  async getInvoiceRegister(
    businessId: number,
    startDate: string,
    endDate: string,
    limit: number,
    invoiceType?: InvoiceType
  ): Promise<InvoiceRegisterResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const rows = await reportingRepository.getInvoiceRegister(
      businessId,
      start,
      end,
      limit,
      invoiceType
    );

    const invoices = rows.map((r) => {
      const totalAmount = toMoneyString(r.totalAmount);
      const paidAmount = toMoneyString(r.paidAmount ?? "0");
      return {
        id: r.id,
        invoiceNumber: r.invoiceNumber,
        financialYear: r.financialYear,
        invoiceType: r.invoiceType,
        partyId: r.partyId,
        partyCode: r.partyCode,
        partyName: r.partyName,
        partyType: r.partyType,
        invoiceDate: r.invoiceDate,
        dueDate: r.dueDate,
        status: r.status,
        subTotal: toMoneyString(r.subTotal),
        taxableAmount: toMoneyString(r.subTotal),
        cgstAmount: r.cgstAmount != null ? toMoneyString(r.cgstAmount) : null,
        sgstAmount: r.sgstAmount != null ? toMoneyString(r.sgstAmount) : null,
        igstAmount: r.igstAmount != null ? toMoneyString(r.igstAmount) : null,
        totalTax: r.totalTax != null ? toMoneyString(r.totalTax) : null,
        totalAmount,
        paidAmount,
        dueAmount: moneySubtract(totalAmount, paidAmount),
        originalBillNumber: r.originalBillNumber,
        partyConsigneeId: r.partyConsigneeId,
        consigneeName: r.consigneeName,
        consigneePhone: r.consigneePhone,
        consigneeEmail: r.consigneeEmail,
        consigneeAddress: r.consigneeAddress,
        consigneeCity: r.consigneeCity,
        consigneeState: r.consigneeState,
        consigneePostalCode: r.consigneePostalCode,
        createdAt: r.createdAt,
      };
    });

    return { period: { startDate, endDate }, limit, invoices };
  }

  /**
   * Debt register: parties that owe the business money (positive ledger running balance).
   */
  async getDebtRegister(businessId: number, limit: number): Promise<DebtRegisterResponseDto> {
    const summaries = await partyLedgerService.getAllPartyLedgerSummaries(businessId);
    const debtors = summaries
      .filter((s) => moneyCompare(s.outstanding, "0") > 0)
      .sort((a, b) => moneyCompare(b.outstanding, a.outstanding));

    const totalReceivable = moneySum(debtors.map((d) => d.outstanding));

    const parties = debtors.slice(0, limit).map((s) => ({
      partyId: s.partyId,
      partyName: s.partyName,
      type: s.partyType,
      openingBalance: s.openingBalance,
      totalInvoiced: s.totalInvoiced,
      totalPaid: s.totalPaid,
      totalCredited: s.totalCredited,
      outstanding: s.outstanding,
    }));

    return {
      limit,
      parties,
      summary: {
        debtorCount: debtors.length,
        totalReceivable,
      },
    };
  }

  /**
   * Payables register: parties the business owes (negative ledger balance), payable as a positive amount.
   */
  async getPayablesRegister(
    businessId: number,
    limit: number
  ): Promise<PayablesRegisterResponseDto> {
    const summaries = await partyLedgerService.getAllPartyLedgerSummaries(businessId);
    const creditors = summaries
      .filter((s) => moneyCompare(s.outstanding, "0") < 0)
      .sort((a, b) => moneyCompare(a.outstanding, b.outstanding));

    const totalPayable = moneySum(creditors.map((c) => moneyNegate(c.outstanding)));

    const parties = creditors.slice(0, limit).map((s) => ({
      partyId: s.partyId,
      partyName: s.partyName,
      type: s.partyType,
      openingBalance: s.openingBalance,
      totalInvoiced: s.totalInvoiced,
      totalPaid: s.totalPaid,
      totalCredited: s.totalCredited,
      payableAmount: moneyNegate(s.outstanding),
    }));

    return {
      limit,
      parties,
      summary: {
        creditorCount: creditors.length,
        totalPayable,
      },
    };
  }

  async getReceivablesAging(
    businessId: number,
    limit: number,
    asOfDate?: string
  ): Promise<ReceivablesAgingResponseDto> {
    const asOf = asOfDate ? parseDateOnly(asOfDate) : new Date();
    const rows = await reportingRepository.getReceivablesAgingLines(businessId, asOf);

    let current = "0.00";
    let days1to30 = "0.00";
    let days31to60 = "0.00";
    let days61to90 = "0.00";
    let days91plus = "0.00";

    const lines = rows.map((r) => {
      const total = toMoneyString(r.totalAmount);
      const paid = toMoneyString(r.paidAmount);
      const dueAmount = moneySubtract(total, paid);
      const { daysPastDue, agingBucket } = computeAgingBucket(r.invoiceDate, r.dueDate, asOf);

      switch (agingBucket) {
        case "CURRENT":
          current = moneyAdd(current, dueAmount);
          break;
        case "DAYS_1_30":
          days1to30 = moneyAdd(days1to30, dueAmount);
          break;
        case "DAYS_31_60":
          days31to60 = moneyAdd(days31to60, dueAmount);
          break;
        case "DAYS_61_90":
          days61to90 = moneyAdd(days61to90, dueAmount);
          break;
        case "DAYS_91_PLUS":
          days91plus = moneyAdd(days91plus, dueAmount);
          break;
        default:
          break;
      }

      return {
        invoiceId: r.id,
        invoiceNumber: r.invoiceNumber,
        invoiceType: r.invoiceType,
        partyId: r.partyId,
        partyCode: r.partyCode,
        partyName: r.partyName,
        invoiceDate: isoDateOnly(startOfCalendarDay(r.invoiceDate)),
        dueDate: r.dueDate != null ? isoDateOnly(startOfCalendarDay(r.dueDate)) : null,
        totalAmount: total,
        paidAmount: paid,
        dueAmount,
        daysPastDue,
        agingBucket,
      };
    });

    const totalDue = moneySum([current, days1to30, days31to60, days61to90, days91plus]);

    return {
      asOf: isoDateOnly(asOf),
      limit,
      lines: lines.slice(0, limit),
      summary: {
        current,
        days1to30,
        days31to60,
        days61to90,
        days91plus,
        totalDue,
      },
    };
  }

  async getCreditNoteRegister(
    businessId: number,
    startDate: string,
    endDate: string,
    limit: number
  ): Promise<CreditNoteRegisterResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const rows = await reportingRepository.getCreditNoteRegister(businessId, start, end, limit);

    const creditNotes = rows.map((r) => ({
      id: r.id,
      creditNoteNumber: r.creditNoteNumber,
      amount: toMoneyString(r.amount),
      reason: r.reason,
      status: r.status,
      affectsInventory: r.affectsInventory,
      invoiceId: r.invoiceId,
      invoiceNumber: r.invoiceNumber,
      partyId: r.partyId,
      partyName: r.partyName,
      partyCode: r.partyCode,
      createdAt: r.createdAt,
    }));

    return { period: { startDate, endDate }, limit, creditNotes };
  }

  async getPayoutRegister(
    businessId: number,
    startDate: string,
    endDate: string,
    limit: number
  ): Promise<PayoutRegisterResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const rows = await reportingRepository.getPayoutRegister(businessId, start, end, limit);

    const payouts = rows.map((r) => ({
      id: r.id,
      paymentNumber: r.paymentNumber,
      financialYear: r.financialYear,
      paymentCategory: r.paymentCategory as string,
      amount: toMoneyString(r.amount),
      paymentMethod: r.paymentMethod,
      referenceNumber: r.referenceNumber,
      notes: r.notes,
      partyId: r.partyId,
      partyName: r.partyName,
      invoiceId: r.invoiceId,
      payeeName: r.payeeName,
      expenseCategory: r.expenseCategory,
      paidAt: r.paidAt,
      createdAt: r.createdAt,
    }));

    return { period: { startDate, endDate }, limit, payouts };
  }

  async getDashboard(
    businessId: number,
    filter?: "monthly" | "overall",
    startDate?: string,
    endDate?: string
  ): Promise<DashboardResponseDto> {
    let start: Date | null;
    let end: Date | null;
    let periodStartDate: string | null;
    let periodEndDate: string | null;

    if (filter === "monthly") {
      const now = new Date();
      start = new Date(now.getFullYear(), now.getMonth(), 1);
      end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
      periodStartDate = isoDateOnly(start);
      periodEndDate = isoDateOnly(end);
    } else if (filter === "overall") {
      start = null;
      end = null;
      periodStartDate = null;
      periodEndDate = null;
    } else {
      if (startDate === undefined || endDate === undefined) {
        throw new ApiError(400, "startDate and endDate are required when filter is not provided", {
          code: ErrorCode.BAD_REQUEST,
        });
      }
      start = new Date(startDate);
      end = new Date(endDate);
      periodStartDate = startDate;
      periodEndDate = endDate;
    }

    const [receiptTotals, invoiceTotals, payoutTotals, summaries] = await Promise.all([
      reportingRepository.getDashboardReceiptTotals(businessId, start, end),
      reportingRepository.getDashboardInvoiceTotals(businessId, start, end),
      reportingRepository.getDashboardPayoutTotals(businessId, start, end),
      partyLedgerService.getAllPartyLedgerSummaries(businessId),
    ]);

    let totalReceivable = "0.00";
    let debtorCount = 0;
    let totalPayable = "0.00";
    let creditorCount = 0;
    for (const s of summaries) {
      if (moneyCompare(s.outstanding, "0") > 0) {
        totalReceivable = moneyAdd(totalReceivable, s.outstanding);
        debtorCount++;
      } else if (moneyCompare(s.outstanding, "0") < 0) {
        totalPayable = moneyAdd(totalPayable, moneyNegate(s.outstanding));
        creditorCount++;
      }
    }

    return {
      filter: filter ?? null,
      period: { startDate: periodStartDate, endDate: periodEndDate },
      receipts: {
        count: receiptTotals.count,
        totalAmount: toMoneyString(receiptTotals.totalAmount),
      },
      invoices: {
        count: invoiceTotals.count,
        totalAmount: toMoneyString(invoiceTotals.totalAmount),
        salesAmount: toMoneyString(invoiceTotals.salesAmount),
        purchaseAmount: toMoneyString(invoiceTotals.purchaseAmount),
      },
      payouts: {
        count: payoutTotals.count,
        totalAmount: toMoneyString(payoutTotals.totalAmount),
      },
      debt: {
        totalReceivable,
        debtorCount,
      },
      payables: {
        totalPayable,
        creditorCount,
      },
    };
  }
}

export const reportingService = new ReportingService();

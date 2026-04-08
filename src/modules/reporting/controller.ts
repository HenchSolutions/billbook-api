import { Request, Response } from "express";
import { rowsToCsv } from "../../utils/report-csv.js";
import { getBusinessId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import {
  DashboardQuerySchema,
  DebtRegisterQuerySchema,
  ReceivablesAgingQuerySchema,
  ReportRegisterQuerySchema,
} from "../../utils/validation/reporting.js";
import {
  creditNoteRegisterToCsv,
  debtRegisterToCsv,
  invoiceRegisterToCsv,
  payablesRegisterToCsv,
  payoutRegisterToCsv,
  receiptRegisterToCsv,
  receivablesAgingToCsv,
  transactionRegisterToCsv,
} from "./csv-maps.js";
import { reportingService } from "./service.js";

function sendCsv(
  res: Response,
  filename: string,
  headers: string[],
  rows: Record<string, string>[]
) {
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  return res.send(rowsToCsv(headers, rows));
}

export class ReportingController {
  async getReceiptRegister(req: Request, res: Response) {
    const q = ReportRegisterQuerySchema.parse(req.query);
    const report = await reportingService.getReceiptRegister(
      getBusinessId(req),
      q.startDate,
      q.endDate,
      q.limit
    );
    if (q.format === "csv") {
      const { headers, rows } = receiptRegisterToCsv(report);
      return sendCsv(res, "receipt-register.csv", headers, rows);
    }
    return ResponseHelper.success(res, report, "Receipt register retrieved successfully");
  }

  async getInvoiceRegister(req: Request, res: Response) {
    const q = ReportRegisterQuerySchema.parse(req.query);
    const report = await reportingService.getInvoiceRegister(
      getBusinessId(req),
      q.startDate,
      q.endDate,
      q.limit
    );
    if (q.format === "csv") {
      const { headers, rows } = invoiceRegisterToCsv(report);
      return sendCsv(res, "invoice-register.csv", headers, rows);
    }
    return ResponseHelper.success(res, report, "Invoice register retrieved successfully");
  }

  async getDebtRegister(req: Request, res: Response) {
    const q = DebtRegisterQuerySchema.parse(req.query);
    const report = await reportingService.getDebtRegister(getBusinessId(req), q.limit);
    if (q.format === "csv") {
      const { headers, rows } = debtRegisterToCsv(report);
      return sendCsv(res, "debt-register.csv", headers, rows);
    }
    return ResponseHelper.success(res, report, "Debt register retrieved successfully");
  }

  async getPayablesRegister(req: Request, res: Response) {
    const q = DebtRegisterQuerySchema.parse(req.query);
    const report = await reportingService.getPayablesRegister(getBusinessId(req), q.limit);
    if (q.format === "csv") {
      const { headers, rows } = payablesRegisterToCsv(report);
      return sendCsv(res, "payables-register.csv", headers, rows);
    }
    return ResponseHelper.success(res, report, "Payables register retrieved successfully");
  }

  async getReceivablesAging(req: Request, res: Response) {
    const q = ReceivablesAgingQuerySchema.parse(req.query);
    const report = await reportingService.getReceivablesAging(getBusinessId(req), q.limit, q.asOf);
    if (q.format === "csv") {
      const { headers, rows } = receivablesAgingToCsv(report);
      return sendCsv(res, "receivables-aging.csv", headers, rows);
    }
    return ResponseHelper.success(res, report, "Receivables aging retrieved successfully");
  }

  async getCreditNoteRegister(req: Request, res: Response) {
    const q = ReportRegisterQuerySchema.parse(req.query);
    const report = await reportingService.getCreditNoteRegister(
      getBusinessId(req),
      q.startDate,
      q.endDate,
      q.limit
    );
    if (q.format === "csv") {
      const { headers, rows } = creditNoteRegisterToCsv(report);
      return sendCsv(res, "credit-note-register.csv", headers, rows);
    }
    return ResponseHelper.success(res, report, "Credit note register retrieved successfully");
  }

  async getPayoutRegister(req: Request, res: Response) {
    const q = ReportRegisterQuerySchema.parse(req.query);
    const report = await reportingService.getPayoutRegister(
      getBusinessId(req),
      q.startDate,
      q.endDate,
      q.limit
    );
    if (q.format === "csv") {
      const { headers, rows } = payoutRegisterToCsv(report);
      return sendCsv(res, "payout-register.csv", headers, rows);
    }
    return ResponseHelper.success(res, report, "Payout register retrieved successfully");
  }

  async getTransactionRegister(req: Request, res: Response) {
    const q = ReportRegisterQuerySchema.parse(req.query);
    const report = await reportingService.getTransactionRegister(
      getBusinessId(req),
      q.startDate,
      q.endDate,
      q.limit
    );
    if (q.format === "csv") {
      const { headers, rows } = transactionRegisterToCsv(report);
      return sendCsv(res, "transaction-register.csv", headers, rows);
    }
    return ResponseHelper.success(res, report, "Transaction register retrieved successfully");
  }

  async getDashboard(req: Request, res: Response) {
    const q = DashboardQuerySchema.parse(req.query);
    const report = await reportingService.getDashboard(getBusinessId(req), q.startDate, q.endDate);
    return ResponseHelper.success(res, report, "Dashboard retrieved successfully");
  }
}

export const reportingController = new ReportingController();

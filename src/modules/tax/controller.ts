import { Request, Response } from "express";
import { getBusinessId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { DateRangeSchema } from "../../utils/validation/index.js";
import { taxService } from "./service.js";

export class TaxController {
  async getGSTSummary(req: Request, res: Response) {
    const validated = DateRangeSchema.parse(req.query);
    const summary = await taxService.getGSTSummary(
      getBusinessId(req),
      validated.startDate,
      validated.endDate
    );
    return ResponseHelper.success(res, summary, "GST summary retrieved successfully");
  }

  /**
   * GET /tax/gst/export
   * Returns GST data in export-ready format (JSON with metadata).
   * Scoped by business_id.
   */
  async exportGSTReport(req: Request, res: Response) {
    const validated = DateRangeSchema.parse(req.query);
    const businessId = getBusinessId(req);
    const { startDate, endDate } = validated;
    const [summary, itemized] = await Promise.all([
      taxService.getGSTSummary(businessId, startDate, endDate),
      taxService.getItemizedTaxReport(businessId, startDate, endDate),
    ]);

    return ResponseHelper.success(
      res,
      {
        format: "json",
        exportedAt: new Date().toISOString(),
        period: summary.period,
        summary: {
          totalCgst: summary.totalCgst,
          totalSgst: summary.totalSgst,
          totalIgst: summary.totalIgst,
        },
        input: summary.input,
        monthlyBreakdown: summary.monthlyBreakdown,
        invoices: itemized.invoices,
        invoiceCount: itemized.count,
      },
      "GST export generated successfully"
    );
  }

  async getItemizedTaxReport(req: Request, res: Response) {
    const validated = DateRangeSchema.parse(req.query);
    const report = await taxService.getItemizedTaxReport(
      getBusinessId(req),
      validated.startDate,
      validated.endDate
    );
    return ResponseHelper.success(res, report, "Itemized tax report retrieved successfully");
  }
}

export const taxController = new TaxController();

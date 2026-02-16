import { Request, Response } from "express";
import { getBusinessId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { DateRangeSchema } from "../../utils/validation.js";
import { reportingService } from "./service.js";

export class ReportingController {
  async getSalesReport(req: Request, res: Response) {
    const validated = DateRangeSchema.parse(req.query);
    const report = await reportingService.getSalesReport(
      getBusinessId(req),
      validated.startDate,
      validated.endDate
    );
    return ResponseHelper.success(res, report, "Sales report retrieved successfully");
  }

  /**
   * GET /reports/sales/export
   * Returns sales data in export-ready format (JSON with metadata).
   * In future iterations this can return CSV/Excel signed URLs.
   */
  async exportSalesReport(req: Request, res: Response) {
    const validated = DateRangeSchema.parse(req.query);
    const report = await reportingService.getSalesReport(
      getBusinessId(req),
      validated.startDate,
      validated.endDate
    );

    return ResponseHelper.success(
      res,
      {
        format: "json",
        exportedAt: new Date().toISOString(),
        period: report.period,
        recordCount: report.sales.length,
        data: report.sales,
        summary: report.summary,
      },
      "Sales export generated successfully"
    );
  }

  async getPartyOutstandingReport(req: Request, res: Response) {
    const report = await reportingService.getPartyOutstandingReport(getBusinessId(req));
    return ResponseHelper.success(res, report, "Party outstanding report retrieved successfully");
  }

  async getProductSalesReport(req: Request, res: Response) {
    const validated = DateRangeSchema.parse(req.query);
    const report = await reportingService.getProductSalesReport(
      getBusinessId(req),
      validated.startDate,
      validated.endDate
    );
    return ResponseHelper.success(res, report, "Product sales report retrieved successfully");
  }
}

export const reportingController = new ReportingController();

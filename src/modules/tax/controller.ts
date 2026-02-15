import { Request, Response } from "express";
import { getBusinessId } from "../../utils/request.helpers";
import { ResponseHelper } from "../../utils/response.helper";
import { DateRangeSchema } from "../../utils/validation";
import { taxService } from "./service";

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

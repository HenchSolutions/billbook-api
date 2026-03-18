import { Request, Response } from "express";
import { toAlertResponseDto } from "../../dtos/index.js";
import { getBusinessId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { parsePathId } from "../../utils/route-params.js";
import { alertService } from "./service.js";

export class AlertController {
  async listAlerts(req: Request, res: Response) {
    const businessId = getBusinessId(req);
    const unreadOnly = req.query.unreadOnly === "true";
    const alerts = await alertService.listAlerts(businessId, unreadOnly);
    return ResponseHelper.success(
      res,
      { alerts: alerts.map(toAlertResponseDto), count: alerts.length },
      "Alerts retrieved successfully"
    );
  }

  async markAsRead(req: Request, res: Response) {
    const businessId = getBusinessId(req);
    const alertId = parsePathId(req.params.alertId, "alertId");
    const alert = await alertService.markAsRead(alertId, businessId);
    return ResponseHelper.success(res, toAlertResponseDto(alert), "Alert marked as read");
  }
}

export const alertController = new AlertController();

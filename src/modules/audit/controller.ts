import { Request, Response } from "express";
import { getBusinessId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { parsePathId } from "../../utils/route-params.js";
import { AuditActionSchema, AuditQuerySchema } from "../../utils/validation/index.js";
import { auditService } from "./service.js";

export class AuditController {
  async getAuditLogs(req: Request, res: Response) {
    const { page, pageSize, ...filters } = AuditQuerySchema.parse(req.query);
    const logs = await auditService.getAuditLogs(getBusinessId(req), page, pageSize, filters);
    return ResponseHelper.success(res, logs, "Audit logs retrieved successfully");
  }

  async getAuditLogsByAction(req: Request, res: Response) {
    const { page, pageSize, ...filters } = AuditActionSchema.parse(req.query);
    const result = await auditService.getAuditLogs(getBusinessId(req), page, pageSize, filters);
    return ResponseHelper.success(res, result, "Audit logs filtered by action");
  }

  async getAuditUsers(req: Request, res: Response) {
    const users = await auditService.getAuditUsers(getBusinessId(req));
    return ResponseHelper.success(res, { users }, "Audit log users retrieved successfully");
  }

  async getAuditLogsByResource(req: Request, res: Response) {
    const { resourceType, resourceId } = req.params;
    const result = await auditService.getAuditLogsByResource(
      getBusinessId(req),
      String(resourceType),
      parsePathId(resourceId, "resourceId")
    );
    return ResponseHelper.success(res, result, "Audit logs for resource retrieved successfully");
  }
}

export const auditController = new AuditController();

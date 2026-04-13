import { Request, Response } from "express";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import {
  ExtendBusinessValiditySchema,
  ListAdminBusinessesQuerySchema,
  ListAdminTransactionsQuerySchema,
} from "../../utils/validation/index.js";
import { adminService } from "./service.js";

export class AdminController {
  async listBusinesses(req: Request, res: Response) {
    const q = ListAdminBusinessesQuerySchema.parse(req.query);
    const result = await adminService.listRegisteredBusinesses(q.limit, q.offset);
    return ResponseHelper.success(res, result, "OK");
  }

  async listPlatformTransactions(req: Request, res: Response) {
    const q = ListAdminTransactionsQuerySchema.parse(req.query);
    const result = await adminService.listPlatformTransactions(
      q.startDate,
      q.endDate,
      q.limit,
      q.offset,
      q.businessId
    );
    return ResponseHelper.success(res, result, "OK");
  }

  async extendValidity(req: Request, res: Response) {
    const businessId = Number.parseInt(req.params.businessId ?? "", 10);
    if (!Number.isFinite(businessId) || businessId < 1) {
      throw new ApiError(400, "Invalid business id", { code: ErrorCode.BAD_REQUEST });
    }
    const body = ExtendBusinessValiditySchema.parse(req.body);
    const result = await adminService.extendBusinessValidity(
      businessId,
      body.additionalDays,
      body.remarks
    );
    return ResponseHelper.success(res, result, "Validity updated");
  }
}

export const adminController = new AdminController();

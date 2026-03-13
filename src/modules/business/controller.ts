import { Request, Response } from "express";
import { toBusinessProfileResponseDto, toBusinessUserResponseDto } from "../../dtos/index.js";
import { getBusinessId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { BusinessProfileSchema } from "../../utils/validation/index.js";
import { businessService } from "./service.js";

export class BusinessController {
  async getProfile(req: Request, res: Response) {
    const profile = await businessService.getBusinessProfile(getBusinessId(req));
    return ResponseHelper.success(
      res,
      toBusinessProfileResponseDto(profile),
      "Business profile retrieved successfully"
    );
  }

  async updateProfile(req: Request, res: Response) {
    const validated = BusinessProfileSchema.parse(req.body);
    const updated = await businessService.updateBusinessProfile(getBusinessId(req), validated);
    return ResponseHelper.success(
      res,
      toBusinessProfileResponseDto(updated),
      "Business profile updated successfully"
    );
  }

  async getUsers(req: Request, res: Response) {
    const users = await businessService.getBusinessUsers(getBusinessId(req));
    return ResponseHelper.success(
      res,
      { users: users.map(toBusinessUserResponseDto), count: users.length },
      "Business users retrieved successfully"
    );
  }

  async getDashboard(req: Request, res: Response) {
    const dashboard = await businessService.getBusinessDashboard(getBusinessId(req));
    return ResponseHelper.success(res, dashboard, "Dashboard data retrieved successfully");
  }
}

export const businessController = new BusinessController();

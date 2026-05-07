import { Request, Response } from "express";
import { toBusinessProfileResponseDto, toBusinessUserResponseDto } from "../../dtos/index.js";
import { getBusinessId, getUserId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { parsePathId } from "../../utils/route-params.js";
import {
  BusinessTypeValueSchema,
  BusinessProfileSchema,
  BusinessDashboardQuerySchema,
  CreateStaffSchema,
  UpdateBusinessSettingsSchema,
  UpdateStaffMembershipSchema,
} from "../../utils/validation/index.js";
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

  async createStaff(req: Request, res: Response) {
    const validated = CreateStaffSchema.parse(req.body);
    const row = await businessService.createStaffMember(getBusinessId(req), validated);
    return ResponseHelper.created(
      res,
      toBusinessUserResponseDto(row),
      "Staff member added successfully"
    );
  }

  async updateStaffMembership(req: Request, res: Response) {
    const validated = UpdateStaffMembershipSchema.parse(req.body);
    const membershipId = parsePathId(req.params.businessUserId, "businessUserId");
    const row = await businessService.updateStaffMembership(
      getBusinessId(req),
      membershipId,
      validated
    );
    return ResponseHelper.success(
      res,
      toBusinessUserResponseDto(row),
      "Team member updated successfully"
    );
  }

  async getDashboard(req: Request, res: Response) {
    const q = BusinessDashboardQuerySchema.parse(req.query);
    const dashboard = await businessService.getBusinessDashboard(getBusinessId(req), {
      filter: q.filter,
      startDate: q.startDate,
      endDate: q.endDate,
    });
    return ResponseHelper.success(res, dashboard, "Dashboard data retrieved successfully");
  }

  async getSettings(req: Request, res: Response) {
    const data = await businessService.getBusinessSettings(getBusinessId(req));
    return ResponseHelper.success(res, data, "Business settings retrieved successfully");
  }

  async updateSettings(req: Request, res: Response) {
    const validated = UpdateBusinessSettingsSchema.parse(req.body);
    const data = await businessService.updateBusinessSettings(
      getBusinessId(req),
      validated,
      getUserId(req)
    );
    return ResponseHelper.success(res, data, "Business settings updated successfully");
  }

  async listBusinessTypes(req: Request, res: Response) {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const limit = req.query.limit != null ? parseInt(String(req.query.limit)) : undefined;
    const rows = await businessService.listBusinessTypes(getBusinessId(req), { search, limit });
    return ResponseHelper.success(
      res,
      {
        businessTypes: rows.map((r) => ({
          id: r.id,
          name: r.name,
          isPredefined: r.businessId == null,
        })),
        count: rows.length,
      },
      "Business types retrieved successfully"
    );
  }

  async createBusinessType(req: Request, res: Response) {
    const validated = BusinessTypeValueSchema.parse(req.body);
    const created = await businessService.createBusinessType(
      getBusinessId(req),
      getUserId(req),
      validated
    );
    return ResponseHelper.created(
      res,
      { id: created.id, name: created.name, isPredefined: false },
      "Business type created successfully"
    );
  }

  async updateBusinessType(req: Request, res: Response) {
    const validated = BusinessTypeValueSchema.parse(req.body);
    const updated = await businessService.updateBusinessType(
      parsePathId(req.params.businessTypeId, "businessTypeId"),
      getBusinessId(req),
      validated
    );
    return ResponseHelper.success(
      res,
      { id: updated.id, name: updated.name, isPredefined: false },
      "Business type updated successfully"
    );
  }

  async deleteBusinessType(req: Request, res: Response) {
    const deleted = await businessService.deleteBusinessType(
      parsePathId(req.params.businessTypeId, "businessTypeId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(
      res,
      { id: deleted.id, name: deleted.name, isPredefined: false },
      "Business type deleted successfully"
    );
  }

  async listIndustryTypes(req: Request, res: Response) {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const limit = req.query.limit != null ? parseInt(String(req.query.limit)) : undefined;
    const rows = await businessService.listIndustryTypes(getBusinessId(req), { search, limit });
    return ResponseHelper.success(
      res,
      {
        industryTypes: rows.map((r) => ({
          id: r.id,
          name: r.name,
          isPredefined: r.businessId == null,
        })),
        count: rows.length,
      },
      "Industry types retrieved successfully"
    );
  }

  async createIndustryType(req: Request, res: Response) {
    const validated = BusinessTypeValueSchema.parse(req.body);
    const created = await businessService.createIndustryType(
      getBusinessId(req),
      getUserId(req),
      validated
    );
    return ResponseHelper.created(
      res,
      { id: created.id, name: created.name, isPredefined: false },
      "Industry type created successfully"
    );
  }

  async updateIndustryType(req: Request, res: Response) {
    const validated = BusinessTypeValueSchema.parse(req.body);
    const updated = await businessService.updateIndustryType(
      parsePathId(req.params.industryTypeId, "industryTypeId"),
      getBusinessId(req),
      validated
    );
    return ResponseHelper.success(
      res,
      { id: updated.id, name: updated.name, isPredefined: false },
      "Industry type updated successfully"
    );
  }

  async deleteIndustryType(req: Request, res: Response) {
    const deleted = await businessService.deleteIndustryType(
      parsePathId(req.params.industryTypeId, "industryTypeId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(
      res,
      { id: deleted.id, name: deleted.name, isPredefined: false },
      "Industry type deleted successfully"
    );
  }
}

export const businessController = new BusinessController();

import { Request, Response } from "express";
import {
  PAGE_IMPLIES_LEGACY_CAPABILITIES,
  PAGE_IMPLIES_PAGE_KEYS,
  PERMISSION_CATALOG,
} from "../../constants/permissions.js";
import { getBusinessId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { parsePathId } from "../../utils/route-params.js";
import { CreateRoleGroupSchema, UpdateRoleGroupSchema } from "../../utils/validation/role-group.js";
import { roleGroupService } from "./service.js";

export class RoleGroupController {
  async getCatalog(_req: Request, res: Response) {
    const flat = roleGroupService.getPermissionCatalog();
    return ResponseHelper.success(
      res,
      {
        ...flat,
        catalog: PERMISSION_CATALOG,
        pageImplies: PAGE_IMPLIES_PAGE_KEYS,
        pageImpliesLegacyCapabilities: PAGE_IMPLIES_LEGACY_CAPABILITIES,
      },
      "Permission catalog retrieved successfully"
    );
  }

  async listGroups(req: Request, res: Response) {
    const rows = await roleGroupService.listGroups(getBusinessId(req));
    return ResponseHelper.success(res, { roleGroups: rows }, "Role groups retrieved successfully");
  }

  async getGroup(req: Request, res: Response) {
    const id = parsePathId(req.params.roleGroupId, "roleGroupId");
    const row = await roleGroupService.getGroup(getBusinessId(req), id);
    return ResponseHelper.success(res, row, "Role group retrieved successfully");
  }

  async createGroup(req: Request, res: Response) {
    const validated = CreateRoleGroupSchema.parse(req.body);
    const row = await roleGroupService.createGroup(getBusinessId(req), validated);
    return ResponseHelper.created(res, row, "Role group created successfully");
  }

  async updateGroup(req: Request, res: Response) {
    const id = parsePathId(req.params.roleGroupId, "roleGroupId");
    const validated = UpdateRoleGroupSchema.parse(req.body);
    const row = await roleGroupService.updateGroup(getBusinessId(req), id, validated);
    return ResponseHelper.success(res, row, "Role group updated successfully");
  }

  async deleteGroup(req: Request, res: Response) {
    const id = parsePathId(req.params.roleGroupId, "roleGroupId");
    await roleGroupService.deleteGroup(getBusinessId(req), id);
    return ResponseHelper.success(res, { id }, "Role group deleted successfully");
  }
}

export const roleGroupController = new RoleGroupController();

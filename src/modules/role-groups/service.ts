import { ApiError, ErrorCode } from "../../constants/index.js";
import {
  ALL_PAGE_PERMISSION_KEYS,
  PERMISSION_CATALOG,
  assertEveryCapabilityIsCoveredBySomePage,
} from "../../constants/permissions.js";
import { roleGroupRepository } from "./repository.js";

export class RoleGroupService {
  getPermissionCatalog() {
    assertEveryCapabilityIsCoveredBySomePage();

    const listedKeys = new Set<string>();
    const walk = (nodes: typeof PERMISSION_CATALOG) => {
      for (const node of nodes) {
        if (node.type === "permission") {
          listedKeys.add(node.key);
          continue;
        }
        walk(node.children);
      }
    };
    walk(PERMISSION_CATALOG);

    if (
      listedKeys.size !== ALL_PAGE_PERMISSION_KEYS.length ||
      ALL_PAGE_PERMISSION_KEYS.some((key) => !listedKeys.has(key))
    ) {
      throw new ApiError(500, "Page permission catalog is out of sync with page keys", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    return { keys: ALL_PAGE_PERMISSION_KEYS };
  }

  async listGroups(businessId: number) {
    const rows = await roleGroupRepository.listByBusiness(businessId);
    const ids = rows.map((rg) => rg.id);
    const keysByGroup = await roleGroupRepository.getPermissionKeysByGroupIds(ids);
    return rows.map((rg) => ({
      id: rg.id,
      businessId: rg.business_id,
      name: rg.name,
      description: rg.description,
      isActive: rg.is_active,
      permissionKeys: keysByGroup.get(rg.id) ?? [],
      createdAt: rg.created_at,
      updatedAt: rg.updated_at,
    }));
  }

  async getGroup(businessId: number, roleGroupId: number) {
    const rg = await roleGroupRepository.findByIdForBusiness(roleGroupId, businessId);
    if (!rg) {
      throw new ApiError(404, "Role group not found", { code: ErrorCode.NOT_FOUND });
    }
    const permissionKeys = await roleGroupRepository.getPermissionKeys(rg.id);
    return {
      id: rg.id,
      businessId: rg.business_id,
      name: rg.name,
      description: rg.description,
      isActive: rg.is_active,
      permissionKeys,
      createdAt: rg.created_at,
      updatedAt: rg.updated_at,
    };
  }

  async createGroup(
    businessId: number,
    input: {
      name: string;
      description?: string | null;
      isActive?: boolean;
      permissionKeys: string[];
    }
  ) {
    const keys = input.permissionKeys;
    const name = input.name.trim();
    if (!name) {
      throw new ApiError(400, "Name is required", { code: ErrorCode.BAD_REQUEST });
    }
    const rg = await roleGroupRepository.insertWithPermissions(
      businessId,
      {
        name,
        description: input.description?.trim() ?? null,
        isActive: input.isActive ?? true,
      },
      keys
    );
    return this.getGroup(businessId, rg.id);
  }

  async updateGroup(
    businessId: number,
    roleGroupId: number,
    input: {
      name?: string;
      description?: string | null;
      isActive?: boolean;
      permissionKeys?: string[];
    }
  ) {
    const existing = await roleGroupRepository.findByIdForBusiness(roleGroupId, businessId);
    if (!existing) {
      throw new ApiError(404, "Role group not found", { code: ErrorCode.NOT_FOUND });
    }

    if (input.name != null || input.description !== undefined || input.isActive != null) {
      const name = input.name != null ? input.name.trim() : undefined;
      if (name !== undefined && !name) {
        throw new ApiError(400, "Name cannot be empty", { code: ErrorCode.BAD_REQUEST });
      }
      await roleGroupRepository.updateMeta(roleGroupId, businessId, {
        ...(name !== undefined ? { name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isActive != null ? { isActive: input.isActive } : {}),
      });
    }

    if (input.permissionKeys) {
      await roleGroupRepository.replacePermissions(roleGroupId, input.permissionKeys);
    }

    return this.getGroup(businessId, roleGroupId);
  }

  async deleteGroup(businessId: number, roleGroupId: number) {
    const existing = await roleGroupRepository.findByIdForBusiness(roleGroupId, businessId);
    if (!existing) {
      throw new ApiError(404, "Role group not found", { code: ErrorCode.NOT_FOUND });
    }
    const members = await roleGroupRepository.countMembers(roleGroupId, businessId);
    if (members > 0) {
      throw new ApiError(409, "Cannot delete a role group that is assigned to team members", {
        code: ErrorCode.CONFLICT,
      });
    }
    await roleGroupRepository.deleteHard(roleGroupId, businessId);
  }
}

export const roleGroupService = new RoleGroupService();

import { and, eq } from "drizzle-orm";
import { expandRoleGroupStoredKeysToCapabilities } from "../constants/permissions.js";
import { db } from "../db/client.js";
import { roleGroupPermissions, roleGroups } from "../db/schema/index.js";

export type StaffPermissionLoadError = "not_found" | "inactive";

export async function loadStaffPermissionKeysForBusiness(
  businessId: number,
  roleGroupId: number
): Promise<
  | { ok: true; keys: Set<string>; storedKeys: string[] }
  | { ok: false; error: StaffPermissionLoadError }
> {
  const rows = await db
    .select({
      isActive: roleGroups.is_active,
      key: roleGroupPermissions.permission_key,
    })
    .from(roleGroups)
    .leftJoin(roleGroupPermissions, eq(roleGroupPermissions.role_group_id, roleGroups.id))
    .where(and(eq(roleGroups.id, roleGroupId), eq(roleGroups.business_id, businessId)));

  if (rows.length === 0) {
    return { ok: false, error: "not_found" };
  }

  if (!rows[0].isActive) {
    return { ok: false, error: "inactive" };
  }

  const storedKeys = rows.map((r) => r.key).filter((k): k is string => k != null && k !== "");
  const keys = expandRoleGroupStoredKeysToCapabilities(storedKeys);
  return { ok: true, keys, storedKeys };
}

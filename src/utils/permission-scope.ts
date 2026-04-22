import { and, eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { roleGroupPermissions, roleGroups } from "../db/schema/index.js";

export type StaffPermissionLoadError = "not_found" | "inactive";

/**
 * Loads STAFF permission keys in one round-trip (role group must belong to `businessId`).
 * Empty permission set is valid (no access until keys are granted).
 */
export async function loadStaffPermissionKeysForBusiness(
  businessId: number,
  roleGroupId: number
): Promise<{ ok: true; keys: Set<string> } | { ok: false; error: StaffPermissionLoadError }> {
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

  const keys = rows.map((r) => r.key).filter((k): k is string => k != null && k !== "");
  return { ok: true, keys: new Set(keys) };
}

import { DEFAULT_STAFF_ROLE_PERMISSIONS } from "../../constants/permissions.js";
import { roleGroupPermissions, roleGroups } from "../../db/schema/index.js";
import type { BusinessSettingsTx } from "../../types/business-settings.types.js";

/** Seeds the default team role group for new businesses (matches legacy STAFF access). */
export async function seedDefaultRoleGroupForBusiness(
  tx: BusinessSettingsTx,
  businessId: number
): Promise<void> {
  const [rg] = await tx
    .insert(roleGroups)
    .values({
      business_id: businessId,
      name: "Default (team)",
      description: "Full operational access (same as legacy staff).",
      is_active: true,
    })
    .returning();

  if (!rg) {
    throw new Error("Failed to create default role group");
  }

  await tx.insert(roleGroupPermissions).values(
    DEFAULT_STAFF_ROLE_PERMISSIONS.map((permission_key) => ({
      role_group_id: rg.id,
      permission_key,
    }))
  );
}

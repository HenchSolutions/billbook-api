import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { businessUsers, roleGroupPermissions, roleGroups } from "../../db/schema/index.js";

export class RoleGroupRepository {
  async listByBusiness(businessId: number) {
    return db
      .select()
      .from(roleGroups)
      .where(eq(roleGroups.business_id, businessId))
      .orderBy(desc(roleGroups.updated_at));
  }

  async findByIdForBusiness(roleGroupId: number, businessId: number) {
    const rows = await db
      .select()
      .from(roleGroups)
      .where(and(eq(roleGroups.id, roleGroupId), eq(roleGroups.business_id, businessId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async getPermissionKeys(roleGroupId: number): Promise<string[]> {
    const rows = await db
      .select({ key: roleGroupPermissions.permission_key })
      .from(roleGroupPermissions)
      .where(eq(roleGroupPermissions.role_group_id, roleGroupId));
    return rows.map((r) => r.key);
  }

  /** One query for all groups in `listGroups` (avoids N+1). */
  async getPermissionKeysByGroupIds(roleGroupIds: number[]): Promise<Map<number, string[]>> {
    const map = new Map<number, string[]>();
    if (roleGroupIds.length === 0) return map;
    for (const id of roleGroupIds) {
      map.set(id, []);
    }
    const rows = await db
      .select({
        roleGroupId: roleGroupPermissions.role_group_id,
        key: roleGroupPermissions.permission_key,
      })
      .from(roleGroupPermissions)
      .where(inArray(roleGroupPermissions.role_group_id, roleGroupIds));
    for (const row of rows) {
      const list = map.get(row.roleGroupId);
      if (list) list.push(row.key);
    }
    return map;
  }

  async countMembers(roleGroupId: number, businessId: number): Promise<number> {
    const [row] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(businessUsers)
      .where(
        and(eq(businessUsers.business_id, businessId), eq(businessUsers.role_group_id, roleGroupId))
      );
    return Number(row?.c ?? 0);
  }

  async replacePermissions(roleGroupId: number, keys: string[]) {
    await db
      .delete(roleGroupPermissions)
      .where(eq(roleGroupPermissions.role_group_id, roleGroupId));
    if (keys.length === 0) return;
    await db
      .insert(roleGroupPermissions)
      .values(keys.map((permission_key) => ({ role_group_id: roleGroupId, permission_key })));
  }

  async insertWithPermissions(
    businessId: number,
    data: { name: string; description: string | null; isActive: boolean },
    keys: string[]
  ) {
    return await db.transaction(async (tx) => {
      const [rg] = await tx
        .insert(roleGroups)
        .values({
          business_id: businessId,
          name: data.name,
          description: data.description,
          is_active: data.isActive,
        })
        .returning();
      if (!rg) throw new Error("Failed to create role group");
      if (keys.length > 0) {
        await tx
          .insert(roleGroupPermissions)
          .values(keys.map((permission_key) => ({ role_group_id: rg.id, permission_key })));
      }
      return rg;
    });
  }

  async updateMeta(
    roleGroupId: number,
    businessId: number,
    patch: { name?: string; description?: string | null; isActive?: boolean }
  ) {
    const [row] = await db
      .update(roleGroups)
      .set({
        ...(patch.name != null ? { name: patch.name } : {}),
        ...(patch.description !== undefined ? { description: patch.description } : {}),
        ...(patch.isActive != null ? { is_active: patch.isActive } : {}),
        updated_at: new Date(),
      })
      .where(and(eq(roleGroups.id, roleGroupId), eq(roleGroups.business_id, businessId)))
      .returning();
    return row ?? null;
  }

  async deleteHard(roleGroupId: number, businessId: number) {
    await db
      .delete(roleGroups)
      .where(and(eq(roleGroups.id, roleGroupId), eq(roleGroups.business_id, businessId)));
  }
}

export const roleGroupRepository = new RoleGroupRepository();

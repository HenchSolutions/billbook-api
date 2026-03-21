import { eq, and, or, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { units } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";

export class UnitRepository extends BaseRepository<typeof units> {
  constructor() {
    super(db, units, units.id);
  }

  /** List units: predefined (business_id null) + custom for this business. Optional type filter. */
  async listForBusiness(businessId: number, opts?: { type?: "STOCK" | "SERVICE" }) {
    const conditions = [or(eq(units.business_id, businessId), sql`${units.business_id} IS NULL`)];
    if (opts?.type) conditions.push(eq(units.type, opts.type));
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);
    return db
      .select({ id: units.id, value: units.value, label: units.label, type: units.type })
      .from(units)
      .where(where)
      .orderBy(units.type, units.label);
  }

  /** Get unit by id; returns null if not found. */
  async getById(id: number) {
    return this.findOne([eq(units.id, id)]);
  }

  /** True if a unit with this value already exists (global or for this business). Case-insensitive. */
  async valueExists(businessId: number, value: string): Promise<boolean> {
    const v = value.trim();
    const rows = await db
      .select({ id: units.id })
      .from(units)
      .where(
        or(
          sql`${units.business_id} IS NULL AND LOWER(TRIM(${units.value})) = LOWER(${v})`,
          and(eq(units.business_id, businessId), sql`LOWER(TRIM(${units.value})) = LOWER(${v})`)
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  /** True if another unit (global or this business) has this value, excluding unitId. For update. */
  async valueExistsExcluding(
    businessId: number,
    value: string,
    excludeUnitId: number
  ): Promise<boolean> {
    const v = value.trim();
    const rows = await db
      .select({ id: units.id })
      .from(units)
      .where(
        and(
          sql`${units.id} != ${excludeUnitId}`,
          or(
            sql`${units.business_id} IS NULL AND LOWER(TRIM(${units.value})) = LOWER(${v})`,
            and(eq(units.business_id, businessId), sql`LOWER(TRIM(${units.value})) = LOWER(${v})`)
          )
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  /** Create a custom unit for a business (business_id set). */
  async createCustom(
    data: { businessId: number; value: string; label: string; type: string },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .insert(units)
      .values({
        business_id: data.businessId,
        value: data.value.trim(),
        label: data.label.trim(),
        type: data.type,
      })
      .returning();
    return result[0];
  }

  /** Update a custom unit (only when business_id = businessId). */
  async updateCustom(
    unitId: number,
    businessId: number,
    data: { value?: string; label?: string; type?: string },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .update(units)
      .set({
        ...(data.value != null && { value: data.value.trim() }),
        ...(data.label != null && { label: data.label.trim() }),
        ...(data.type != null && { type: data.type }),
      })
      .where(and(eq(units.id, unitId), eq(units.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }

  /** Delete a custom unit (only when business_id = businessId). Predefined units cannot be deleted. */
  async deleteCustom(unitId: number, businessId: number, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const result = await exec
      .delete(units)
      .where(and(eq(units.id, unitId), eq(units.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }
}

export const unitRepository = new UnitRepository();

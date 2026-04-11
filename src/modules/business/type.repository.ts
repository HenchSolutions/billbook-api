import { and, eq, ilike, or, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { businessTypes, industryTypes } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { likePattern } from "../../utils/search.js";

export class BusinessTypeRepository extends BaseRepository<typeof businessTypes> {
  constructor() {
    super(db, businessTypes, businessTypes.id);
  }

  async listForBusiness(businessId: number, opts?: { search?: string; limit?: number }) {
    const limit = opts?.limit ?? 500;
    const searchTerm =
      opts?.search != null && opts.search.trim() !== "" ? opts.search.trim() : null;

    const baseWhere = or(
      eq(businessTypes.business_id, businessId),
      sql`${businessTypes.business_id} IS NULL`
    );

    const where =
      searchTerm == null
        ? baseWhere
        : and(baseWhere, ilike(businessTypes.name, likePattern(searchTerm)));

    return db
      .select({
        id: businessTypes.id,
        name: businessTypes.name,
        businessId: businessTypes.business_id,
      })
      .from(businessTypes)
      .where(where)
      .orderBy(businessTypes.name)
      .limit(limit);
  }

  async getById(id: number) {
    return this.findOne([eq(businessTypes.id, id)]);
  }

  async existsByName(businessId: number, name: string) {
    const v = name.trim();
    const rows = await db
      .select({ id: businessTypes.id })
      .from(businessTypes)
      .where(
        or(
          sql`${businessTypes.business_id} IS NULL AND LOWER(TRIM(${businessTypes.name})) = LOWER(${v})`,
          and(
            eq(businessTypes.business_id, businessId),
            sql`LOWER(TRIM(${businessTypes.name})) = LOWER(${v})`
          )
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  async existsByNameExcluding(businessId: number, name: string, excludeId: number) {
    const v = name.trim();
    const rows = await db
      .select({ id: businessTypes.id })
      .from(businessTypes)
      .where(
        and(
          sql`${businessTypes.id} != ${excludeId}`,
          or(
            sql`${businessTypes.business_id} IS NULL AND LOWER(TRIM(${businessTypes.name})) = LOWER(${v})`,
            and(
              eq(businessTypes.business_id, businessId),
              sql`LOWER(TRIM(${businessTypes.name})) = LOWER(${v})`
            )
          )
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  async createCustom(
    data: { businessId: number; name: string; createdBy?: number },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .insert(businessTypes)
      .values({
        business_id: data.businessId,
        name: data.name.trim(),
        created_by: data.createdBy,
      })
      .returning();
    return result[0];
  }

  async updateCustom(id: number, businessId: number, name: string, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const result = await exec
      .update(businessTypes)
      .set({ name: name.trim(), updated_at: new Date() })
      .where(and(eq(businessTypes.id, id), eq(businessTypes.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }

  async deleteCustom(id: number, businessId: number, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const result = await exec
      .delete(businessTypes)
      .where(and(eq(businessTypes.id, id), eq(businessTypes.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }
}

export class IndustryTypeRepository extends BaseRepository<typeof industryTypes> {
  constructor() {
    super(db, industryTypes, industryTypes.id);
  }

  async listForBusiness(businessId: number, opts?: { search?: string; limit?: number }) {
    const limit = opts?.limit ?? 500;
    const searchTerm =
      opts?.search != null && opts.search.trim() !== "" ? opts.search.trim() : null;

    const baseWhere = or(
      eq(industryTypes.business_id, businessId),
      sql`${industryTypes.business_id} IS NULL`
    );

    const where =
      searchTerm == null
        ? baseWhere
        : and(baseWhere, ilike(industryTypes.name, likePattern(searchTerm)));

    return db
      .select({
        id: industryTypes.id,
        name: industryTypes.name,
        businessId: industryTypes.business_id,
      })
      .from(industryTypes)
      .where(where)
      .orderBy(industryTypes.name)
      .limit(limit);
  }

  async getById(id: number) {
    return this.findOne([eq(industryTypes.id, id)]);
  }

  async existsByName(businessId: number, name: string) {
    const v = name.trim();
    const rows = await db
      .select({ id: industryTypes.id })
      .from(industryTypes)
      .where(
        or(
          sql`${industryTypes.business_id} IS NULL AND LOWER(TRIM(${industryTypes.name})) = LOWER(${v})`,
          and(
            eq(industryTypes.business_id, businessId),
            sql`LOWER(TRIM(${industryTypes.name})) = LOWER(${v})`
          )
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  async existsByNameExcluding(businessId: number, name: string, excludeId: number) {
    const v = name.trim();
    const rows = await db
      .select({ id: industryTypes.id })
      .from(industryTypes)
      .where(
        and(
          sql`${industryTypes.id} != ${excludeId}`,
          or(
            sql`${industryTypes.business_id} IS NULL AND LOWER(TRIM(${industryTypes.name})) = LOWER(${v})`,
            and(
              eq(industryTypes.business_id, businessId),
              sql`LOWER(TRIM(${industryTypes.name})) = LOWER(${v})`
            )
          )
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  async createCustom(
    data: { businessId: number; name: string; createdBy?: number },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .insert(industryTypes)
      .values({
        business_id: data.businessId,
        name: data.name.trim(),
        created_by: data.createdBy,
      })
      .returning();
    return result[0];
  }

  async updateCustom(id: number, businessId: number, name: string, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const result = await exec
      .update(industryTypes)
      .set({ name: name.trim(), updated_at: new Date() })
      .where(and(eq(industryTypes.id, id), eq(industryTypes.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }

  async deleteCustom(id: number, businessId: number, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const result = await exec
      .delete(industryTypes)
      .where(and(eq(industryTypes.id, id), eq(industryTypes.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }
}

export const businessTypeRepository = new BusinessTypeRepository();
export const industryTypeRepository = new IndustryTypeRepository();

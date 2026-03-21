import { eq, and, sql, ilike } from "drizzle-orm";
import { db } from "../../db/client.js";
import { categories } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { likePattern } from "../../utils/search.js";

export class CategoryRepository extends BaseRepository<typeof categories> {
  constructor() {
    super(db, categories, categories.id);
  }

  async createCategory(data: { businessId: number; name: string }, tx?: DrizzleTx) {
    return this.create({ business_id: data.businessId, name: data.name.trim() }, tx);
  }

  /** List categories with optional search by name (case-insensitive). */
  async listByBusiness(businessId: number, opts?: { limit?: number; search?: string }) {
    const limit = opts?.limit ?? 500;
    const searchTerm =
      opts?.search != null && opts.search.trim() !== "" ? opts.search.trim() : null;
    const where =
      searchTerm == null
        ? eq(categories.business_id, businessId)
        : and(
            eq(categories.business_id, businessId),
            ilike(categories.name, likePattern(searchTerm))
          );
    return this.findMany({
      where,
      limit,
      orderBy: { column: categories.name },
    });
  }

  async getByIdAndBusiness(id: number, businessId: number) {
    return this.findOne([eq(categories.id, id), eq(categories.business_id, businessId)]);
  }

  async findByNameAndBusiness(name: string, businessId: number) {
    return this.findOne([
      eq(categories.business_id, businessId),
      sql`LOWER(TRIM(${categories.name})) = LOWER(TRIM(${name}))`,
    ]);
  }
}

export const categoryRepository = new CategoryRepository();

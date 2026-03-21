import { or, ilike } from "drizzle-orm";
import { categories, items } from "../../db/schema/index.js";
import { likePattern } from "../../utils/search.js";

/**
 * Build case-insensitive search condition across item name, description, category name, HSN, SAC.
 * Use when items is joined with categories (leftJoin). Pattern: %term% on each field.
 */
export function itemSearchCondition(term: string) {
  const pattern = likePattern(term);
  return or(
    ilike(items.name, pattern),
    ilike(items.description, pattern),
    ilike(categories.name, pattern),
    ilike(items.hsn_code, pattern),
    ilike(items.sac_code, pattern)
  );
}

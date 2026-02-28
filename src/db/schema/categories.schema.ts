import { relations } from "drizzle-orm";
import { index, integer, pgTable, serial, unique, varchar } from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";

/** Categories for item master (e.g. Stationery, Dairy). One per business; items reference by category_id. */
export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
  },
  (table) => ({
    businessIdx: index("idx_categories_business_id").on(table.business_id),
    businessNameUnique: unique("uq_categories_business_name").on(table.business_id, table.name),
  })
);

export const categoriesRelations = relations(categories, ({ one }) => ({
  business: one(businesses, {
    fields: [categories.business_id],
    references: [businesses.id],
  }),
}));

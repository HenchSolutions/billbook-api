import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";
import { users } from "./users.schema.js";

/** Categories for item master (e.g. Stationery, Dairy). One per business; items reference by category_id. */
export const categories = pgTable(
  "categories",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_by: integer("created_by").references(() => users.id),
    updated_by: integer("updated_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    updated_ip: varchar("updated_ip", { length: 50 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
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

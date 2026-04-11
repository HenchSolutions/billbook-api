import { relations, sql } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";
import { users } from "./users.schema.js";

/** Business type options.
 * - business_id IS NULL: predefined global values.
 * - business_id SET: custom value created by that business.
 */
export const businessTypes = pgTable(
  "business_types",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_by: integer("created_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    updated_ip: varchar("updated_ip", { length: 50 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_business_types_business_id").on(table.business_id),
    uqGlobalName: uniqueIndex("uq_business_types_global_name")
      .on(table.name)
      .where(sql`${table.business_id} is null`),
    uqBusinessName: uniqueIndex("uq_business_types_business_name")
      .on(table.business_id, table.name)
      .where(sql`${table.business_id} is not null`),
  })
);

/** Industry type options.
 * - business_id IS NULL: predefined global values.
 * - business_id SET: custom value created by that business.
 */
export const industryTypes = pgTable(
  "industry_types",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 100 }).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_by: integer("created_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    updated_ip: varchar("updated_ip", { length: 50 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_industry_types_business_id").on(table.business_id),
    uqGlobalName: uniqueIndex("uq_industry_types_global_name")
      .on(table.name)
      .where(sql`${table.business_id} is null`),
    uqBusinessName: uniqueIndex("uq_industry_types_business_name")
      .on(table.business_id, table.name)
      .where(sql`${table.business_id} is not null`),
  })
);

export const businessTypesRelations = relations(businessTypes, ({ one }) => ({
  business: one(businesses, {
    fields: [businessTypes.business_id],
    references: [businesses.id],
  }),
}));

export const industryTypesRelations = relations(industryTypes, ({ one }) => ({
  business: one(businesses, {
    fields: [industryTypes.business_id],
    references: [businesses.id],
  }),
}));

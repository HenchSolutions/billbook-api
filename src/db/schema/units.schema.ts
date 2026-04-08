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

/**
 * Units for item quantity (create/edit item dropdown).
 * - business_id IS NULL: predefined units shared by all businesses (e.g. nos, kg, hr).
 * - business_id SET: custom unit added by that business.
 * Items.unit remains a varchar; this table only provides the option list (no FK).
 */
export const units = pgTable(
  "units",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    value: varchar("value", { length: 50 }).notNull(),
    label: varchar("label", { length: 100 }).notNull(),
    type: varchar("type", { length: 20 }).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_by: integer("created_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    updated_ip: varchar("updated_ip", { length: 50 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_units_business_id").on(table.business_id),
    typeIdx: index("idx_units_type").on(table.type),
    uqGlobalValue: uniqueIndex("uq_units_global_value")
      .on(table.value)
      .where(sql`${table.business_id} is null`),
    uqBusinessValue: uniqueIndex("uq_units_business_value")
      .on(table.business_id, table.value)
      .where(sql`${table.business_id} is not null`),
  })
);

export const unitsRelations = relations(units, ({ one }) => ({
  business: one(businesses, {
    fields: [units.business_id],
    references: [businesses.id],
  }),
}));

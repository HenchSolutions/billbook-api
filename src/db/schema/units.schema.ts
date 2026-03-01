import { relations } from "drizzle-orm";
import { index, integer, pgTable, serial, varchar } from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";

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
    /** Short value for storage (e.g. "nos", "kg", "hr"). Used in items.unit. */
    value: varchar("value", { length: 50 }).notNull(),
    /** Display label (e.g. "Numbers (nos)", "Hours (hr)"). */
    label: varchar("label", { length: 100 }).notNull(),
    /** STOCK = quantity units (pieces, kg, litre); SERVICE = time/scope (hour, day, project, task). */
    type: varchar("type", { length: 20 }).notNull(),
  },
  (table) => ({
    businessIdx: index("idx_units_business_id").on(table.business_id),
    typeIdx: index("idx_units_type").on(table.type),
  })
);

export const unitsRelations = relations(units, ({ one }) => ({
  business: one(businesses, {
    fields: [units.business_id],
    references: [businesses.id],
  }),
}));

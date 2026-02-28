import { relations } from "drizzle-orm";
import {
  boolean,
  decimal,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";
import { categories } from "./categories.schema.js";
import { stockEntries, stockLedger } from "./stock.schema.js";

/** Item master: template for stock items or services. No stock-related fields; stock data lives on stock_entries/ledger. */
export const items = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    type: varchar("type", { length: 20 }).default("STOCK").notNull(), // STOCK | SERVICE
    hsn_code: varchar("hsn_code", { length: 8 }),
    sac_code: varchar("sac_code", { length: 6 }),
    category_id: integer("category_id").references(() => categories.id, { onDelete: "set null" }),
    /** Measuring unit for quantity: e.g. kg (solid), litre (liquid), nos/pcs (pieces). All stock and invoice quantities for this item are in this unit. */
    unit: varchar("unit", { length: 50 }).default("nos").notNull(),
    description: text("description"),
    is_taxable: boolean("is_taxable").default(true).notNull(),
    tax_type: varchar("tax_type", { length: 20 }).default("GST").notNull(),
    cgst_rate: decimal("cgst_rate", { precision: 5, scale: 2 }).default("0"),
    sgst_rate: decimal("sgst_rate", { precision: 5, scale: 2 }).default("0"),
    igst_rate: decimal("igst_rate", { precision: 5, scale: 2 }).default("0"),
    other_tax_name: varchar("other_tax_name", { length: 100 }),
    other_tax_rate: decimal("other_tax_rate", { precision: 5, scale: 2 }).default("0"),
    is_deleted: boolean("is_deleted").default(false).notNull(),
    deleted_at: timestamp("deleted_at"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_items_business_id").on(table.business_id),
    typeIdx: index("idx_items_type").on(table.type),
    hsnIdx: index("idx_items_hsn_code").on(table.hsn_code),
    categoryIdx: index("idx_items_category_id").on(table.category_id),
    businessDeletedIdx: index("idx_items_business_deleted").on(table.business_id, table.is_deleted),
    /** Composite for list-by-category and name ordering; supports efficient search/filter. */
    businessNameIdx: index("idx_items_business_name").on(table.business_id, table.name),
  })
);

export const itemsRelations = relations(items, ({ many, one }) => ({
  category: one(categories, {
    fields: [items.category_id],
    references: [categories.id],
  }),
  stockEntries: many(stockEntries),
  stockLedger: many(stockLedger),
  business: one(businesses, {
    fields: [items.business_id],
    references: [businesses.id],
  }),
}));

export const taxConfigs = pgTable(
  "tax_configs",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    item_id: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    state: varchar("state", { length: 100 }).notNull(),
    cgst_rate: decimal("cgst_rate", { precision: 5, scale: 2 }).default("0"),
    sgst_rate: decimal("sgst_rate", { precision: 5, scale: 2 }).default("0"),
    igst_rate: decimal("igst_rate", { precision: 5, scale: 2 }).default("0"),
    reverse_charge: boolean("reverse_charge").default(false),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_tax_configs_business_id").on(table.business_id),
    itemIdx: index("idx_tax_configs_item_id").on(table.item_id),
    stateIdx: index("idx_tax_configs_state").on(table.state),
  })
);

export const taxConfigRelations = relations(taxConfigs, ({ one }) => ({
  item: one(items, {
    fields: [taxConfigs.item_id],
    references: [items.id],
  }),
  business: one(businesses, {
    fields: [taxConfigs.business_id],
    references: [businesses.id],
  }),
}));

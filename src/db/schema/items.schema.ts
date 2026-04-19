import { relations, sql } from "drizzle-orm";
import {
  boolean,
  decimal,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";
import { categories } from "./categories.schema.js";
import { stockEntries, stockLedger } from "./stock.schema.js";
import { users } from "./users.schema.js";

/** Item master: template for stock items or services. No stock-related fields; stock data lives on stock_entries/ledger. */
export const items = pgTable(
  "items",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    /** Unique per business (e.g. ITM-00001); used in transactions and exports. */
    item_code: varchar("item_code", { length: 50 }).notNull(),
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
    /** Minimum stock level: LOW_STOCK alert when on-hand quantity is below this. Null = no alert. STOCK items only. */
    min_stock_threshold: decimal("min_stock_threshold", { precision: 15, scale: 2 }),
    /** Inactive items appear only in item list; excluded from stock, invoices, dropdowns. */
    is_active: boolean("is_active").default(true).notNull(),
    created_by: integer("created_by").references(() => users.id),
    updated_by: integer("updated_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    updated_ip: varchar("updated_ip", { length: 50 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_items_business_id").on(table.business_id),
    itemCodeUnique: unique("uq_items_business_item_code").on(table.business_id, table.item_code),
    itemNameUnique: uniqueIndex("uq_items_business_name_ci").on(
      table.business_id,
      sql`LOWER(TRIM(${table.name}))`
    ),
    typeIdx: index("idx_items_type").on(table.type),
    hsnIdx: index("idx_items_hsn_code").on(table.hsn_code),
    categoryIdx: index("idx_items_category_id").on(table.category_id),
    businessActiveIdx: index("idx_items_business_active").on(table.business_id, table.is_active),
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

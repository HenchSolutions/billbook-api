import { relations } from "drizzle-orm";
import {
  boolean,
  date,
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
import { items } from "./items.schema.js";
import { parties } from "./parties.schema.js";
import { users } from "./users.schema.js";

/** Stock entry: one purchase/batch of an item. Quantity is immutable; use adjustments for corrections. */
export const stockEntries = pgTable(
  "stock_entries",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    item_id: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    /** ADD_STOCK = manual add-stock API; PURCHASE_INVOICE = batch created when a purchase invoice is finalized. */
    entry_source: varchar("entry_source", { length: 30 })
      .notNull()
      .default("ADD_STOCK")
      .$type<"ADD_STOCK" | "PURCHASE_INVOICE">(),
    purchase_date: date("purchase_date").notNull(),
    quantity: decimal("quantity", { precision: 15, scale: 2 }).notNull(),
    selling_price: decimal("selling_price", { precision: 15, scale: 2 }),
    purchase_price: decimal("purchase_price", { precision: 15, scale: 2 }),
    supplier_id: integer("supplier_id").references(() => parties.id, { onDelete: "set null" }),
    is_active: boolean("is_active").default(true).notNull(),
    created_by: integer("created_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_stock_entries_business_id").on(table.business_id),
    itemIdx: index("idx_stock_entries_item_id").on(table.item_id),
    supplierIdx: index("idx_stock_entries_supplier_id").on(table.supplier_id),
    purchaseDateIdx: index("idx_stock_entries_purchase_date").on(table.purchase_date),
  })
);

export const stockEntriesRelations = relations(stockEntries, ({ one }) => ({
  item: one(items, {
    fields: [stockEntries.item_id],
    references: [items.id],
  }),
  business: one(businesses, {
    fields: [stockEntries.business_id],
    references: [businesses.id],
  }),
  supplier: one(parties, {
    fields: [stockEntries.supplier_id],
    references: [parties.id],
  }),
}));

export const stockLedger = pgTable(
  "stock_ledger",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    item_id: integer("item_id")
      .notNull()
      .references(() => items.id, { onDelete: "cascade" }),
    movement_type: varchar("movement_type", { length: 20 }).notNull(),
    quantity: decimal("quantity", { precision: 15, scale: 2 }).notNull(),
    reference_id: integer("reference_id"),
    reference_type: varchar("reference_type", { length: 20 }),
    // Actor who performed the stock movement (especially important for ADJUSTMENT type)
    created_by: integer("created_by").references(() => users.id),
    notes: text("notes"),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_stock_ledger_business_id").on(table.business_id),
    itemIdx: index("idx_stock_ledger_item_id").on(table.item_id),
    movementIdx: index("idx_stock_ledger_movement_type").on(table.movement_type),
    referenceIdx: index("idx_stock_ledger_reference_id").on(table.reference_id),
  })
);

export const stockLedgerRelations = relations(stockLedger, ({ one }) => ({
  item: one(items, {
    fields: [stockLedger.item_id],
    references: [items.id],
  }),
  business: one(businesses, {
    fields: [stockLedger.business_id],
    references: [businesses.id],
  }),
}));

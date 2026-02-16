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
import { invoiceItems } from "./invoices.schema.js";
import { stockLedger } from "./stock.schema.js";

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    type: varchar("type", { length: 20 }).default("STOCK").notNull(),
    hsn_code: varchar("hsn_code", { length: 8 }),
    sac_code: varchar("sac_code", { length: 6 }),
    unit: varchar("unit", { length: 50 }).default("nos").notNull(),
    description: text("description"),
    selling_price: decimal("selling_price", { precision: 15, scale: 2 }),
    purchase_price: decimal("purchase_price", { precision: 15, scale: 2 }),
    cgst_rate: decimal("cgst_rate", { precision: 5, scale: 2 }).default("0"),
    sgst_rate: decimal("sgst_rate", { precision: 5, scale: 2 }).default("0"),
    igst_rate: decimal("igst_rate", { precision: 5, scale: 2 }).default("0"),
    is_deleted: boolean("is_deleted").default(false).notNull(),
    deleted_at: timestamp("deleted_at"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_products_business_id").on(table.business_id),
    typeIdx: index("idx_products_type").on(table.type),
    hsnIdx: index("idx_products_hsn_code").on(table.hsn_code),
    businessDeletedIdx: index("idx_products_business_deleted").on(
      table.business_id,
      table.is_deleted
    ),
  })
);

export const productsRelations = relations(products, ({ many, one }) => ({
  invoiceItems: many(invoiceItems),
  stockLedger: many(stockLedger),
  business: one(businesses, {
    fields: [products.business_id],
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
    product_id: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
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
    productIdx: index("idx_tax_configs_product_id").on(table.product_id),
    stateIdx: index("idx_tax_configs_state").on(table.state),
  })
);

export const taxConfigRelations = relations(taxConfigs, ({ one }) => ({
  product: one(products, {
    fields: [taxConfigs.product_id],
    references: [products.id],
  }),
  business: one(businesses, {
    fields: [taxConfigs.business_id],
    references: [businesses.id],
  }),
}));

import { relations } from "drizzle-orm";
import {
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
import { products } from "./products.schema.js";
import { users } from "./users.schema.js";

export const stockLedger = pgTable(
  "stock_ledger",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    product_id: integer("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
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
    productIdx: index("idx_stock_ledger_product_id").on(table.product_id),
    movementIdx: index("idx_stock_ledger_movement_type").on(table.movement_type),
    referenceIdx: index("idx_stock_ledger_reference_id").on(table.reference_id),
  })
);

export const stockLedgerRelations = relations(stockLedger, ({ one }) => ({
  product: one(products, {
    fields: [stockLedger.product_id],
    references: [products.id],
  }),
  business: one(businesses, {
    fields: [stockLedger.business_id],
    references: [businesses.id],
  }),
}));

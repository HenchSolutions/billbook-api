import { relations } from "drizzle-orm";
import { decimal, index, integer, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";

export const businessSettings = pgTable(
  "business_settings",
  {
    business_id: integer("business_id")
      .primaryKey()
      .references(() => businesses.id, { onDelete: "cascade" }),
    default_due_days: integer("default_due_days"),
    /** Prefix for SALE_INVOICE (default INV). */
    invoice_prefix: varchar("invoice_prefix", { length: 20 }),
    invoice_sequence_start: integer("invoice_sequence_start"),
    sale_return_prefix: varchar("sale_return_prefix", { length: 20 }),
    sale_return_sequence_start: integer("sale_return_sequence_start"),
    purchase_invoice_prefix: varchar("purchase_invoice_prefix", { length: 20 }),
    purchase_invoice_sequence_start: integer("purchase_invoice_sequence_start"),
    purchase_return_prefix: varchar("purchase_return_prefix", { length: 20 }),
    purchase_return_sequence_start: integer("purchase_return_sequence_start"),
    receipt_prefix: varchar("receipt_prefix", { length: 20 }),
    receipt_sequence_start: integer("receipt_sequence_start"),
    payment_prefix: varchar("payment_prefix", { length: 20 }),
    payment_sequence_start: integer("payment_sequence_start"),
    financial_year_start_month: integer("financial_year_start_month"),
    /**
     * Default margin % on purchase cost for per-line list/selling price when `sellingPrice` is omitted.
     * Invoice-level `sellingPriceMarginPercent` overrides for that document.
     */
    default_selling_price_margin_percent: decimal("default_selling_price_margin_percent", {
      precision: 15,
      scale: 2,
    }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_business_settings_business_id").on(table.business_id),
  })
);

export const businessSettingsRelations = relations(businessSettings, ({ one }) => ({
  business: one(businesses, {
    fields: [businessSettings.business_id],
    references: [businesses.id],
  }),
}));

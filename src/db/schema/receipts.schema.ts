import { relations } from "drizzle-orm";
import {
  decimal,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";
import { invoices } from "./invoices.schema.js";
import { parties } from "./parties.schema.js";
import { users } from "./users.schema.js";

/**
 * Money received from a party (physical receipt). Allocations tag amounts to invoices;
 * unallocated balance on the receipt is advance available for future tagging.
 */
export const receipts = pgTable(
  "receipts",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    party_id: integer("party_id")
      .notNull()
      .references(() => parties.id, { onDelete: "restrict" }),
    receipt_number: varchar("receipt_number", { length: 50 }).notNull(),
    financial_year: varchar("financial_year", { length: 9 }).notNull(),
    total_amount: decimal("total_amount", { precision: 15, scale: 2 }).notNull(),
    payment_method: varchar("payment_method", { length: 50 }).notNull(),
    reference_number: varchar("reference_number", { length: 100 }),
    notes: text("notes"),
    received_at: timestamp("received_at").defaultNow().notNull(),
    created_by: integer("created_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    organization_code: varchar("organization_code", { length: 6 }),
    storage_path: varchar("storage_path", { length: 255 }),
    /**
     * Portion of this receipt tagged as settling customer **debit** opening (receivable).
     * Does not post extra ledger lines — the receipt PAYMENT already credits the full total.
     * Capped so party-wide sums never exceed net opening from OPENING_BALANCE ledger lines.
     */
    opening_balance_settlement_amount: decimal("opening_balance_settlement_amount", {
      precision: 15,
      scale: 2,
    })
      .default("0.00")
      .notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    /** Set once cancelled: the row keeps its number but counts in no total. */
    cancelled_at: timestamp("cancelled_at"),
  },
  (table) => ({
    businessIdx: index("idx_receipts_business_id").on(table.business_id),
    partyIdx: index("idx_receipts_party_id").on(table.party_id),
    fyNumberUq: unique("uq_receipts_business_fy_receipt_number").on(
      table.business_id,
      table.financial_year,
      table.receipt_number
    ),
    receivedIdx: index("idx_receipts_received_at").on(table.received_at),
  })
);

export const receiptAllocations = pgTable(
  "receipt_allocations",
  {
    id: serial("id").primaryKey(),
    receipt_id: integer("receipt_id")
      .notNull()
      .references(() => receipts.id, { onDelete: "cascade" }),
    invoice_id: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "restrict" }),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    receiptIdx: index("idx_receipt_allocations_receipt_id").on(table.receipt_id),
    invoiceIdx: index("idx_receipt_allocations_invoice_id").on(table.invoice_id),
    receiptInvoiceUq: unique("uq_receipt_allocations_receipt_invoice").on(
      table.receipt_id,
      table.invoice_id
    ),
  })
);

export const receiptsRelations = relations(receipts, ({ one, many }) => ({
  business: one(businesses, {
    fields: [receipts.business_id],
    references: [businesses.id],
  }),
  party: one(parties, {
    fields: [receipts.party_id],
    references: [parties.id],
  }),
  allocations: many(receiptAllocations),
}));

export const receiptAllocationsRelations = relations(receiptAllocations, ({ one }) => ({
  receipt: one(receipts, {
    fields: [receiptAllocations.receipt_id],
    references: [receipts.id],
  }),
  invoice: one(invoices, {
    fields: [receiptAllocations.invoice_id],
    references: [invoices.id],
  }),
}));

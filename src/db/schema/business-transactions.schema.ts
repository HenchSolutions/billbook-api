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
import { parties } from "./parties.schema.js";
import { partyLedgerEntries } from "./party-ledger.schema.js";

/**
 * Append-only register of financial / accounting events for the business.
 * Rows are written when party ledger entries are created and for expenses (no party ledger row).
 */
export const businessTransactions = pgTable(
  "business_transactions",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    party_id: integer("party_id").references(() => parties.id, { onDelete: "set null" }),
    kind: varchar("kind", { length: 50 }).notNull(),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    reference_type: varchar("reference_type", { length: 50 }),
    reference_id: integer("reference_id"),
    invoice_type: varchar("invoice_type", { length: 30 }),
    invoice_number: varchar("invoice_number", { length: 50 }),
    payment_category: varchar("payment_category", { length: 40 }),
    payment_method: varchar("payment_method", { length: 50 }),
    reference_number: varchar("reference_number", { length: 100 }),
    notes: text("notes"),
    payee_name: varchar("payee_name", { length: 200 }),
    expense_category: varchar("expense_category", { length: 80 }),
    party_ledger_entry_id: integer("party_ledger_entry_id").references(
      () => partyLedgerEntries.id,
      { onDelete: "set null" }
    ),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    businessCreatedIdx: index("idx_business_transactions_business_created").on(
      table.business_id,
      table.created_at
    ),
    partyIdx: index("idx_business_transactions_party").on(table.business_id, table.party_id),
    kindIdx: index("idx_business_transactions_kind").on(table.business_id, table.kind),
  })
);

export const businessTransactionsRelations = relations(businessTransactions, ({ one }) => ({
  business: one(businesses, {
    fields: [businessTransactions.business_id],
    references: [businesses.id],
  }),
  party: one(parties, {
    fields: [businessTransactions.party_id],
    references: [parties.id],
  }),
  partyLedgerEntry: one(partyLedgerEntries, {
    fields: [businessTransactions.party_ledger_entry_id],
    references: [partyLedgerEntries.id],
  }),
}));

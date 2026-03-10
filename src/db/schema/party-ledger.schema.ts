import { relations } from "drizzle-orm";
import {
  decimal,
  index,
  integer,
  pgEnum,
  pgTable,
  serial,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { PARTY_LEDGER_ENTRY_TYPES } from "../../constants/index.js";
import { businesses } from "./business.schema.js";
import { parties } from "./parties.schema.js";

export const partyLedgerEntryTypeEnum = pgEnum("party_ledger_entry_type", PARTY_LEDGER_ENTRY_TYPES);

export const partyLedgerEntries = pgTable(
  "party_ledger_entries",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    party_id: integer("party_id")
      .notNull()
      .references(() => parties.id, { onDelete: "restrict" }),
    entry_type: partyLedgerEntryTypeEnum("entry_type").notNull(),
    reference_id: integer("reference_id"),
    reference_type: varchar("reference_type", { length: 50 }),
    debit_amount: decimal("debit_amount", { precision: 15, scale: 2 }),
    credit_amount: decimal("credit_amount", { precision: 15, scale: 2 }),
    // Running balance: positive => party owes business, negative => business owes party.
    running_balance: decimal("running_balance", { precision: 15, scale: 2 }).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    businessPartyIdx: index("idx_party_ledger_entries_business_party").on(
      table.business_id,
      table.party_id
    ),
    createdAtIdx: index("idx_party_ledger_entries_created_at").on(table.created_at),
    // NOTE: A *partial* unique index for non-opening entries is enforced in SQL
    // migration `drizzle/0005_accounting_core.sql`.
  })
);

export const partyLedgerEntriesRelations = relations(partyLedgerEntries, ({ one }) => ({
  business: one(businesses, {
    fields: [partyLedgerEntries.business_id],
    references: [businesses.id],
  }),
  party: one(parties, {
    fields: [partyLedgerEntries.party_id],
    references: [parties.id],
  }),
}));

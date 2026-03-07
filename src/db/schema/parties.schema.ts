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
import { invoices } from "./invoices.schema.js";

export const parties = pgTable(
  "parties",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    type: varchar("type", { length: 20 }).default("CUSTOMER").notNull(),
    gstin: varchar("gstin", { length: 15 }),
    email: varchar("email", { length: 255 }),
    phone: varchar("phone", { length: 20 }),
    address: text("address"),
    city: varchar("city", { length: 100 }),
    state: varchar("state", { length: 100 }),
    postal_code: varchar("postal_code", { length: 10 }),
    opening_balance: decimal("opening_balance", { precision: 15, scale: 2 }).default("0"),
    /** Active parties are available in normal lists and transactional pickers. */
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_parties_business_id").on(table.business_id),
    typeIdx: index("idx_parties_type").on(table.type),
    gstinIdx: index("idx_parties_gstin").on(table.gstin),
    businessActiveIdx: index("idx_parties_business_active").on(table.business_id, table.is_active),
  })
);

export const partiesRelations = relations(parties, ({ many, one }) => ({
  invoices: many(invoices),
  business: one(businesses, {
    fields: [parties.business_id],
    references: [businesses.id],
  }),
}));

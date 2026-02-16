import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";
import { auditLogs } from "./audit.schema.js";
import { invoices } from "./invoices.schema.js";
import { parties } from "./parties.schema.js";
import { products } from "./products.schema.js";
import { stockLedger } from "./stock.schema.js";
import { subscriptions } from "./subscriptions.schema.js";
import { users } from "./users.schema.js";

export const businesses = pgTable(
  "businesses",
  {
    id: serial("id").primaryKey(),
    owner_id: integer("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    gstin: varchar("gstin", { length: 15 }),
    pan: varchar("pan", { length: 10 }),
    address: text("address"),
    city: varchar("city", { length: 100 }),
    state: varchar("state", { length: 100 }),
    postal_code: varchar("postal_code", { length: 10 }),
    phone: varchar("phone", { length: 20 }),
    email: varchar("email", { length: 255 }),
    tax_type: varchar("tax_type", { length: 20 }).default("GST").notNull(),
    financial_year_start: integer("financial_year_start").default(4).notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    ownerIdx: index("idx_businesses_owner_id").on(table.owner_id),
    gstinIdx: index("idx_businesses_gstin").on(table.gstin),
  })
);

export const businessesRelations = relations(businesses, ({ many }) => ({
  users: many(businessUsers),
  invoices: many(invoices),
  products: many(products),
  parties: many(parties),
  stockLedger: many(stockLedger),
  subscription: many(subscriptions),
  auditLogs: many(auditLogs),
}));

export const businessUsers = pgTable(
  "business_users",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    user_id: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: varchar("role", { length: 20 }).default("STAFF").notNull(),
    permissions: text("permissions"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessUserIdx: index("idx_business_users_business_id").on(table.business_id),
    userIdx: index("idx_business_users_user_id").on(table.user_id),
    uniqueBusinessUser: unique("uq_business_user").on(table.business_id, table.user_id),
  })
);

export const businessUsersRelations = relations(businessUsers, ({ one }) => ({
  user: one(users, {
    fields: [businessUsers.user_id],
    references: [users.id],
  }),
  business: one(businesses, {
    fields: [businessUsers.business_id],
    references: [businesses.id],
  }),
}));

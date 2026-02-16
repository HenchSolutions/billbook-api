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

export const plans = pgTable("plans", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  description: text("description"),
  price: decimal("price", { precision: 10, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 3 }).default("INR").notNull(),
  invoice_limit: integer("invoice_limit").notNull(),
  user_limit: integer("user_limit").notNull(),
  storage_limit_gb: integer("storage_limit_gb").notNull(),
  is_active: boolean("is_active").default(true).notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

export const plansRelations = relations(plans, ({ many }) => ({
  subscriptions: many(subscriptions),
}));

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    plan_id: integer("plan_id")
      .notNull()
      .references(() => plans.id),
    status: varchar("status", { length: 20 }).default("ACTIVE").notNull(),
    start_date: timestamp("start_date").notNull(),
    end_date: timestamp("end_date"),
    invoices_this_month: integer("invoices_this_month").default(0),
    users_count: integer("users_count").default(1),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_subscriptions_business_id").on(table.business_id),
    planIdx: index("idx_subscriptions_plan_id").on(table.plan_id),
    statusIdx: index("idx_subscriptions_status").on(table.status),
    businessStatusIdx: index("idx_subscriptions_business_status").on(
      table.business_id,
      table.status
    ),
  })
);

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  business: one(businesses, {
    fields: [subscriptions.business_id],
    references: [businesses.id],
  }),
  plan: one(plans, {
    fields: [subscriptions.plan_id],
    references: [plans.id],
  }),
}));

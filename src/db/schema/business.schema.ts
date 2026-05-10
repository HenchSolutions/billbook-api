import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";
import { auditLogs } from "./audit.schema.js";
import { invoices } from "./invoices.schema.js";
import { items } from "./items.schema.js";
import { parties } from "./parties.schema.js";
import { stockLedger } from "./stock.schema.js";
import { users } from "./users.schema.js";

export const businesses = pgTable(
  "businesses",
  {
    id: serial("id").primaryKey(),
    owner_id: integer("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    organization_code: varchar("organization_code", { length: 6 }).notNull().unique(),
    country: varchar("country", { length: 100 }).default("India"),
    phone: varchar("phone", { length: 20 }),
    business_type: varchar("business_type", { length: 50 }),
    industry_type: varchar("industry_type", { length: 100 }),
    registration_type: varchar("registration_type", { length: 50 }),
    street: text("street"),
    area: varchar("area", { length: 200 }),
    city: varchar("city", { length: 100 }),
    state: varchar("state", { length: 100 }),
    pincode: varchar("pincode", { length: 10 }),
    gstin: varchar("gstin", { length: 15 }),
    pan: varchar("pan", { length: 10 }),
    financial_year_start: integer("financial_year_start").default(4).notNull(),
    extra_details: text("extra_details").default("[]"),
    signature_url: text("signature_url"),
    logo_url: text("logo_url"),
    email: varchar("email", { length: 255 }),
    transfer_modes: jsonb("transfer_modes").$type<string[]>(),
    tax_type: varchar("tax_type", { length: 20 }).default("GST").notNull(),
    is_active: boolean("is_active").default(true).notNull(),
    /** Who created the business (nullable for self-registration). */
    created_by: integer("created_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    updated_ip: varchar("updated_ip", { length: 50 }),
    /** Validity/trial end; extended by team after initial 15/30 days. */
    validity_end: timestamp("validity_end"),
    contact_person_name: varchar("contact_person_name", { length: 255 }),
    contact_person_mobile: varchar("contact_person_mobile", { length: 20 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    ownerIdx: index("idx_businesses_owner_id").on(table.owner_id),
    gstinIdx: index("idx_businesses_gstin").on(table.gstin),
    orgCodeIdx: index("idx_businesses_org_code").on(table.organization_code),
    countryIdx: index("idx_businesses_country").on(table.country),
    businessTypeIdx: index("idx_businesses_business_type").on(table.business_type),
  })
);

/** Saved payment accounts for invoices (SALE_INVOICE). */
export const businessBankAccounts = pgTable(
  "business_bank_accounts",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 100 }),
    account_holder_name: varchar("account_holder_name", { length: 200 }).notNull(),
    bank_account_number: varchar("bank_account_number", { length: 34 }).notNull(),
    bank_name: varchar("bank_name", { length: 200 }),
    branch_name: varchar("branch_name", { length: 200 }),
    ifsc_code: varchar("ifsc_code", { length: 11 }),
    bank_city: varchar("bank_city", { length: 100 }),
    bank_state: varchar("bank_state", { length: 100 }),
    is_default: boolean("is_default").default(false).notNull(),
    display_order: integer("display_order").default(0).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_business_bank_accounts_business_id").on(table.business_id),
  })
);

export const roleGroups = pgTable(
  "role_groups",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_role_groups_business_id").on(table.business_id),
  })
);

export const roleGroupPermissions = pgTable(
  "role_group_permissions",
  {
    id: serial("id").primaryKey(),
    role_group_id: integer("role_group_id")
      .notNull()
      .references(() => roleGroups.id, { onDelete: "cascade" }),
    permission_key: varchar("permission_key", { length: 100 }).notNull(),
  },
  (table) => ({
    uniqGroupKey: unique("uq_role_group_permission").on(table.role_group_id, table.permission_key),
    roleGroupIdx: index("idx_role_group_permissions_role_group_id").on(table.role_group_id),
  })
);

export const businessesRelations = relations(businesses, ({ many }) => ({
  users: many(businessUsers),
  roleGroups: many(roleGroups),
  invoices: many(invoices),
  bankAccounts: many(businessBankAccounts),
  items: many(items),
  parties: many(parties),
  stockLedger: many(stockLedger),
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
    role_group_id: integer("role_group_id").references(() => roleGroups.id, {
      onDelete: "set null",
    }),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessUserIdx: index("idx_business_users_business_id").on(table.business_id),
    userIdx: index("idx_business_users_user_id").on(table.user_id),
    roleGroupIdx: index("idx_business_users_role_group_id").on(table.role_group_id),
    uniqueBusinessUser: unique("uq_business_user").on(table.business_id, table.user_id),
  })
);

export const roleGroupsRelations = relations(roleGroups, ({ one, many }) => ({
  business: one(businesses, {
    fields: [roleGroups.business_id],
    references: [businesses.id],
  }),
  permissions: many(roleGroupPermissions),
  members: many(businessUsers),
}));

export const roleGroupPermissionsRelations = relations(roleGroupPermissions, ({ one }) => ({
  roleGroup: one(roleGroups, {
    fields: [roleGroupPermissions.role_group_id],
    references: [roleGroups.id],
  }),
}));

export const businessUsersRelations = relations(businessUsers, ({ one }) => ({
  user: one(users, {
    fields: [businessUsers.user_id],
    references: [users.id],
  }),
  business: one(businesses, {
    fields: [businessUsers.business_id],
    references: [businesses.id],
  }),
  roleGroup: one(roleGroups, {
    fields: [businessUsers.role_group_id],
    references: [roleGroups.id],
  }),
}));

export const businessBankAccountsRelations = relations(businessBankAccounts, ({ one }) => ({
  business: one(businesses, {
    fields: [businessBankAccounts.business_id],
    references: [businesses.id],
  }),
}));

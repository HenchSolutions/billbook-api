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
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";
import { users } from "./users.schema.js";

export const invoiceTemplates = pgTable(
  "invoice_templates",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 200 }).notNull(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    /** PLATFORM = reusable across orgs; ORG = custom template for one org. */
    scope: varchar("scope", { length: 20 }).notNull().default("PLATFORM"),
    owner_business_id: integer("owner_business_id").references(() => businesses.id, {
      onDelete: "set null",
    }),
    is_archived: boolean("is_archived").notNull().default(false),
    created_by: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    scopeIdx: index("idx_invoice_templates_scope").on(table.scope),
    ownerBusinessIdx: index("idx_invoice_templates_owner_business_id").on(table.owner_business_id),
  })
);

export const invoiceTemplateVersions = pgTable(
  "invoice_template_versions",
  {
    id: serial("id").primaryKey(),
    template_id: integer("template_id")
      .notNull()
      .references(() => invoiceTemplates.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    status: varchar("status", { length: 20 }).notNull().default("DRAFT"),
    raw_html_storage_path: text("raw_html_storage_path"),
    transformed_html_storage_path: text("transformed_html_storage_path").notNull(),
    transformed_css_storage_path: text("transformed_css_storage_path"),
    placeholder_manifest: jsonb("placeholder_manifest").$type<Record<string, unknown>>(),
    ai_notes: text("ai_notes"),
    preview_pdf_storage_path: text("preview_pdf_storage_path"),
    created_by: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    templateIdx: index("idx_invoice_template_versions_template_id").on(table.template_id),
    templateVersionUq: uniqueIndex("uq_invoice_template_versions_template_version").on(
      table.template_id,
      table.version
    ),
    statusIdx: index("idx_invoice_template_versions_status").on(table.status),
  })
);

export const invoiceTemplateAssignments = pgTable(
  "invoice_template_assignments",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id").references(() => businesses.id, { onDelete: "cascade" }),
    template_version_id: integer("template_version_id")
      .notNull()
      .references(() => invoiceTemplateVersions.id, { onDelete: "restrict" }),
    is_platform_default: boolean("is_platform_default").notNull().default(false),
    created_by: integer("created_by").references(() => users.id, { onDelete: "set null" }),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_invoice_template_assignments_business_id").on(table.business_id),
    templateVersionIdx: index("idx_invoice_template_assignments_template_version_id").on(
      table.template_version_id
    ),
  })
);

export const invoiceTemplatesRelations = relations(invoiceTemplates, ({ many, one }) => ({
  versions: many(invoiceTemplateVersions),
  ownerBusiness: one(businesses, {
    fields: [invoiceTemplates.owner_business_id],
    references: [businesses.id],
  }),
}));

export const invoiceTemplateVersionsRelations = relations(
  invoiceTemplateVersions,
  ({ one, many }) => ({
    template: one(invoiceTemplates, {
      fields: [invoiceTemplateVersions.template_id],
      references: [invoiceTemplates.id],
    }),
    assignments: many(invoiceTemplateAssignments),
  })
);

export const invoiceTemplateAssignmentsRelations = relations(
  invoiceTemplateAssignments,
  ({ one }) => ({
    business: one(businesses, {
      fields: [invoiceTemplateAssignments.business_id],
      references: [businesses.id],
    }),
    templateVersion: one(invoiceTemplateVersions, {
      fields: [invoiceTemplateAssignments.template_version_id],
      references: [invoiceTemplateVersions.id],
    }),
  })
);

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
  unique,
  varchar,
} from "drizzle-orm/pg-core";
import { INVOICE_STATUS_DRAFT, INVOICE_TYPE_SALE_INVOICE } from "../../constants/index.js";
import { businesses, businessBankAccounts } from "./business.schema.js";
import { invoiceTemplateVersions } from "./invoice-templates.schema.js";
import { items } from "./items.schema.js";
import { parties, partyConsignees } from "./parties.schema.js";
import { stockEntries } from "./stock.schema.js";
import { users } from "./users.schema.js";

export const invoices = pgTable(
  "invoices",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    party_id: integer("party_id")
      .notNull()
      .references(() => parties.id, { onDelete: "restrict" }),
    /** Optional selected alternate delivery/pickup address for this invoice. */
    party_consignee_id: integer("party_consignee_id").references(() => partyConsignees.id, {
      onDelete: "set null",
    }),
    consignee_name: varchar("consignee_name", { length: 255 }),
    consignee_phone: varchar("consignee_phone", { length: 20 }),
    consignee_email: varchar("consignee_email", { length: 255 }),
    consignee_address: text("consignee_address"),
    consignee_city: varchar("consignee_city", { length: 100 }),
    consignee_state: varchar("consignee_state", { length: 100 }),
    consignee_postal_code: varchar("consignee_postal_code", { length: 10 }),
    invoice_number: varchar("invoice_number", { length: 50 }).notNull(),
    invoice_date: timestamp("invoice_date").notNull(),
    due_date: timestamp("due_date"),
    /** Vendor's paper invoice no. (free text); PURCHASE_INVOICE / PURCHASE_RETURN. */
    original_bill_number: varchar("original_bill_number", { length: 100 }),
    /** Date on vendor's original bill. */
    original_bill_date: timestamp("original_bill_date"),
    /** Net days from vendor terms (informational; due_date is the payable date). */
    payment_terms_days: integer("payment_terms_days"),
    financial_year: varchar("financial_year", { length: 9 }),
    invoice_type: varchar("invoice_type", { length: 30 })
      .default(INVOICE_TYPE_SALE_INVOICE)
      .notNull(),
    status: varchar("status", { length: 20 }).default(INVOICE_STATUS_DRAFT).notNull(),
    sub_total: decimal("sub_total", { precision: 15, scale: 2 }).notNull(),
    discount_amount: decimal("discount_amount", { precision: 15, scale: 2 }).default("0"),
    discount_percent: decimal("discount_percent", { precision: 5, scale: 2 }).default("0"),
    round_off_amount: decimal("round_off_amount", { precision: 15, scale: 2 }).default("0"),
    cgst_amount: decimal("cgst_amount", { precision: 15, scale: 2 }).default("0"),
    sgst_amount: decimal("sgst_amount", { precision: 15, scale: 2 }).default("0"),
    igst_amount: decimal("igst_amount", { precision: 15, scale: 2 }).default("0"),
    total_tax: decimal("total_tax", { precision: 15, scale: 2 }).default("0"),
    total_amount: decimal("total_amount", { precision: 15, scale: 2 }).notNull(),
    paid_amount: decimal("paid_amount", { precision: 15, scale: 2 }).default("0"),
    /** Optional document-level margin % (e.g. purchase invoice editor). */
    selling_price_margin_percent: decimal("selling_price_margin_percent", {
      precision: 15,
      scale: 2,
    }),
    /** SALE_RETURN: optional link to the original SALE_INVOICE (enforces return qty caps). FK in migration. */
    source_invoice_id: integer("source_invoice_id"),
    notes: text("notes"),
    /** Set when status becomes CANCELLED (draft cancellation). */
    cancellation_reason: text("cancellation_reason"),
    storage_path: varchar("storage_path", { length: 255 }),
    invoice_template_version_id: integer("invoice_template_version_id").references(
      () => invoiceTemplateVersions.id,
      { onDelete: "set null" }
    ),
    /** SALE_INVOICE: saved bank details shown on the PDF for payment. */
    business_bank_account_id: integer("business_bank_account_id").references(
      () => businessBankAccounts.id,
      { onDelete: "set null" }
    ),
    is_deleted: boolean("is_deleted").default(false).notNull(),
    deleted_at: timestamp("deleted_at"),
    created_by: integer("created_by").references(() => users.id),
    /** Denormalized for reporting/export without joins. */
    organization_code: varchar("organization_code", { length: 6 }),
    party_code: varchar("party_code", { length: 50 }),
    /** D = Debit (receivable), C = Credit (payable); derived from invoice_type. */
    debit_credit_indicator: varchar("debit_credit_indicator", { length: 1 }),
    created_ip: varchar("created_ip", { length: 50 }),
    updated_ip: varchar("updated_ip", { length: 50 }),
    finalized_at: timestamp("finalized_at"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_invoices_business_id").on(table.business_id),
    partyIdx: index("idx_invoices_party_id").on(table.party_id),
    invoiceNumberIdx: unique("uq_invoices_business_fy_invoice_number").on(
      table.business_id,
      table.financial_year,
      table.invoice_number
    ),
    statusIdx: index("idx_invoices_status").on(table.status),
    typeIdx: index("idx_invoices_type").on(table.invoice_type),
    businessBankAccountIdx: index("idx_invoices_business_bank_account_id").on(
      table.business_bank_account_id
    ),
    dateIdx: index("idx_invoices_invoice_date").on(table.invoice_date),
    businessDeletedIdx: index("idx_invoices_business_deleted").on(
      table.business_id,
      table.is_deleted
    ),
    businessStatusIdx: index("idx_invoices_business_status").on(table.business_id, table.status),
  })
);

export const invoicesRelations = relations(invoices, ({ many, one }) => ({
  items: many(invoiceItems),
  payments: many(payments),
  creditNotes: many(creditNotes),
  business: one(businesses, {
    fields: [invoices.business_id],
    references: [businesses.id],
  }),
  party: one(parties, {
    fields: [invoices.party_id],
    references: [parties.id],
  }),
  partyConsignee: one(partyConsignees, {
    fields: [invoices.party_consignee_id],
    references: [partyConsignees.id],
  }),
  createdBy: one(users, {
    fields: [invoices.created_by],
    references: [users.id],
  }),
  invoiceTemplateVersion: one(invoiceTemplateVersions, {
    fields: [invoices.invoice_template_version_id],
    references: [invoiceTemplateVersions.id],
  }),
  businessBankAccount: one(businessBankAccounts, {
    fields: [invoices.business_bank_account_id],
    references: [businessBankAccounts.id],
  }),
}));

export const invoiceItems = pgTable(
  "invoice_items",
  {
    id: serial("id").primaryKey(),
    invoice_id: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    /** Null for vendor bill lines copied without a catalog item (purchase / purchase return). */
    item_id: integer("item_id").references(() => items.id),
    stock_entry_id: integer("stock_entry_id").references(() => stockEntries.id),
    /** Free-text line label from vendor invoice when item_id is null. */
    line_description: text("line_description"),
    line_hsn_code: varchar("line_hsn_code", { length: 20 }),
    line_sac_code: varchar("line_sac_code", { length: 20 }),
    quantity: decimal("quantity", { precision: 15, scale: 2 }).notNull(),
    unit_price: decimal("unit_price", { precision: 15, scale: 2 }).notNull(),
    /** Per-unit selling/list price excl. line GST (purchase lines); drives stock batch selling_price on finalize. */
    selling_price: decimal("selling_price", { precision: 15, scale: 2 }),
    discount_percent: decimal("discount_percent", { precision: 5, scale: 2 }).default("0"),
    discount_amount: decimal("discount_amount", { precision: 15, scale: 2 }).default("0"),
    line_total: decimal("line_total", { precision: 15, scale: 2 }).notNull(),
    cgst_rate: decimal("cgst_rate", { precision: 5, scale: 2 }).default("0"),
    sgst_rate: decimal("sgst_rate", { precision: 5, scale: 2 }).default("0"),
    igst_rate: decimal("igst_rate", { precision: 5, scale: 2 }).default("0"),
    cgst_amount: decimal("cgst_amount", { precision: 15, scale: 2 }).default("0"),
    sgst_amount: decimal("sgst_amount", { precision: 15, scale: 2 }).default("0"),
    igst_amount: decimal("igst_amount", { precision: 15, scale: 2 }).default("0"),
    /** SALE_RETURN: links to a line on the source sale invoice. FK in migration. */
    source_invoice_item_id: integer("source_invoice_item_id"),
    created_by: integer("created_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    invoiceIdx: index("idx_invoice_items_invoice_id").on(table.invoice_id),
    itemIdx: index("idx_invoice_items_item_id").on(table.item_id),
    stockEntryIdx: index("idx_invoice_items_stock_entry_id").on(table.stock_entry_id),
    sourceInvoiceItemIdx: index("idx_invoice_items_source_invoice_item_id").on(
      table.source_invoice_item_id
    ),
  })
);

export const invoiceItemsRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, {
    fields: [invoiceItems.invoice_id],
    references: [invoices.id],
  }),
  item: one(items, {
    fields: [invoiceItems.item_id],
    references: [items.id],
  }),
  stockEntry: one(stockEntries, {
    fields: [invoiceItems.stock_entry_id],
    references: [stockEntries.id],
  }),
}));

export const payments = pgTable(
  "payments",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    /** Required for party-linked rows; null only for EXPENSE (payee_name used). */
    party_id: integer("party_id").references(() => parties.id, { onDelete: "restrict" }),
    invoice_id: integer("invoice_id").references(() => invoices.id, { onDelete: "cascade" }),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    payment_method: varchar("payment_method", { length: 50 }).notNull(),
    reference_number: varchar("reference_number", { length: 100 }),
    notes: text("notes"),
    created_at: timestamp("created_at").defaultNow().notNull(),
    /**
     * Outbound only: SALE_RETURN_REFUND | PARTY_PAYMENT | EXPENSE. PARTY_PAYMENT may set invoice_id for PURCHASE_INVOICE settlement.
     * Null = legacy inbound payment row (pre-receipts).
     */
    payment_category: varchar("payment_category", { length: 40 }),
    /** Outbound voucher number e.g. PAY-000001 (per business + FY). */
    payment_number: varchar("payment_number", { length: 50 }),
    financial_year: varchar("financial_year", { length: 9 }),
    /** EXPENSE: who was paid; optional label for PARTY_PAYMENT. */
    payee_name: varchar("payee_name", { length: 200 }),
    expense_category: varchar("expense_category", { length: 80 }),
    storage_path: varchar("storage_path", { length: 255 }),
    created_by: integer("created_by").references(() => users.id),
    created_ip: varchar("created_ip", { length: 50 }),
    /** The day the money was paid; reports and the party ledger go by this, not `created_at`. */
    paid_at: timestamp("paid_at").defaultNow().notNull(),
    /** Set once cancelled: the row keeps its number but counts in no total. */
    cancelled_at: timestamp("cancelled_at"),
  },
  (table) => ({
    businessIdx: index("idx_payments_business_id").on(table.business_id),
    partyIdx: index("idx_payments_party_id").on(table.party_id),
    invoiceIdx: index("idx_payments_invoice_id").on(table.invoice_id),
    categoryIdx: index("idx_payments_payment_category").on(table.payment_category),
    paymentNumberUnique: unique("uq_payments_business_fy_number").on(
      table.business_id,
      table.financial_year,
      table.payment_number
    ),
  })
);

export const paymentsRelations = relations(payments, ({ one }) => ({
  invoice: one(invoices, {
    fields: [payments.invoice_id],
    references: [invoices.id],
  }),
  business: one(businesses, {
    fields: [payments.business_id],
    references: [businesses.id],
  }),
  party: one(parties, {
    fields: [payments.party_id],
    references: [parties.id],
  }),
}));

export const creditNotes = pgTable(
  "credit_notes",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    invoice_id: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    credit_note_number: varchar("credit_note_number", { length: 50 }).notNull(),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    reason: text("reason"),
    status: varchar("status", { length: 20 }).default("DRAFT").notNull(),
    affects_inventory: boolean("affects_inventory").default(false).notNull(),
    is_deleted: boolean("is_deleted").default(false).notNull(),
    deleted_at: timestamp("deleted_at"),
    created_by: integer("created_by").references(() => users.id),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_credit_notes_business_id").on(table.business_id),
    invoiceIdx: index("idx_credit_notes_invoice_id").on(table.invoice_id),
    creditNoteNumberIdx: unique("uq_credit_notes_business_number").on(
      table.business_id,
      table.credit_note_number
    ),
    businessDeletedIdx: index("idx_credit_notes_business_deleted").on(
      table.business_id,
      table.is_deleted
    ),
  })
);

/** Allocations of a credit note to finalized sale invoices (updates invoice paid_amount; party ledger is on credit note create). */
export const creditNoteAllocations = pgTable(
  "credit_note_allocations",
  {
    id: serial("id").primaryKey(),
    credit_note_id: integer("credit_note_id")
      .notNull()
      .references(() => creditNotes.id, { onDelete: "cascade" }),
    invoice_id: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "restrict" }),
    amount: decimal("amount", { precision: 15, scale: 2 }).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    creditNoteIdx: index("idx_credit_note_allocations_credit_note_id").on(table.credit_note_id),
    invoiceIdx: index("idx_credit_note_allocations_invoice_id").on(table.invoice_id),
    creditNoteInvoiceUq: unique("uq_credit_note_allocations_cn_invoice").on(
      table.credit_note_id,
      table.invoice_id
    ),
  })
);

export const creditNotesRelations = relations(creditNotes, ({ one, many }) => ({
  invoice: one(invoices, {
    fields: [creditNotes.invoice_id],
    references: [invoices.id],
  }),
  business: one(businesses, {
    fields: [creditNotes.business_id],
    references: [businesses.id],
  }),
  allocations: many(creditNoteAllocations),
}));

export const creditNoteAllocationsRelations = relations(creditNoteAllocations, ({ one }) => ({
  creditNote: one(creditNotes, {
    fields: [creditNoteAllocations.credit_note_id],
    references: [creditNotes.id],
  }),
  invoice: one(invoices, {
    fields: [creditNoteAllocations.invoice_id],
    references: [invoices.id],
  }),
}));

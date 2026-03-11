import { relations } from "drizzle-orm";
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  date,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";
import {
  INVOICE_COMMUNICATION_ACTIONS,
  INVOICE_COMMUNICATION_CHANNELS,
} from "../../constants/index.js";
import { businesses } from "./business.schema.js";
import { invoices } from "./invoices.schema.js";

export const invoiceCommunicationChannelEnum = pgEnum(
  "invoice_communication_channel",
  INVOICE_COMMUNICATION_CHANNELS
);

export const invoiceCommunicationActionEnum = pgEnum(
  "invoice_communication_action",
  INVOICE_COMMUNICATION_ACTIONS
);

export const invoiceCommunications = pgTable(
  "invoice_communications",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    invoice_id: integer("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    channel: invoiceCommunicationChannelEnum("channel").notNull(),
    action: invoiceCommunicationActionEnum("action").notNull(),
    metadata: jsonb("metadata"),
    // Used for idempotency "per day".
    action_date: date("action_date").defaultNow().notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    invoiceIdx: index("idx_invoice_communications_invoice_id").on(table.invoice_id),
    businessIdx: index("idx_invoice_communications_business_id").on(table.business_id),
    idempotentIdx: unique("uq_invoice_communications_per_day").on(
      table.business_id,
      table.invoice_id,
      table.action,
      table.action_date
    ),
  })
);

export const invoiceCommunicationsRelations = relations(invoiceCommunications, ({ one }) => ({
  business: one(businesses, {
    fields: [invoiceCommunications.business_id],
    references: [businesses.id],
  }),
  invoice: one(invoices, {
    fields: [invoiceCommunications.invoice_id],
    references: [invoices.id],
  }),
}));

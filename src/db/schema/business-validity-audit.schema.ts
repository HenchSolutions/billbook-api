import { relations } from "drizzle-orm";
import { integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";

export const businessValidityAudit = pgTable("business_validity_audit", {
  id: serial("id").primaryKey(),
  business_id: integer("business_id")
    .notNull()
    .references(() => businesses.id, { onDelete: "cascade" }),
  previous_validity_end: timestamp("previous_validity_end"),
  new_validity_end: timestamp("new_validity_end").notNull(),
  remarks: text("remarks").notNull(),
  created_at: timestamp("created_at").defaultNow().notNull(),
});

export const businessValidityAuditRelations = relations(businessValidityAudit, ({ one }) => ({
  business: one(businesses, {
    fields: [businessValidityAudit.business_id],
    references: [businesses.id],
  }),
}));

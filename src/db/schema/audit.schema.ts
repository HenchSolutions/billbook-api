import { relations } from "drizzle-orm";
import { index, integer, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";
import { users } from "./users.schema.js";

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    user_id: integer("user_id").references(() => users.id),
    // Actor role at the time of the action (OWNER/STAFF). Captured for forensic audit
    // so role changes after the fact don't obscure who had what access.
    actor_role: varchar("actor_role", { length: 20 }),
    action: varchar("action", { length: 50 }).notNull(),
    resource_type: varchar("resource_type", { length: 100 }).notNull(),
    resource_id: integer("resource_id"),
    changes: text("changes"),
    ip_address: varchar("ip_address", { length: 50 }),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_audit_logs_business_id").on(table.business_id),
    userIdx: index("idx_audit_logs_user_id").on(table.user_id),
    actionIdx: index("idx_audit_logs_action").on(table.action),
    createdAtIdx: index("idx_audit_logs_created_at").on(table.created_at),
  })
);

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  user: one(users, {
    fields: [auditLogs.user_id],
    references: [users.id],
  }),
  business: one(businesses, {
    fields: [auditLogs.business_id],
    references: [businesses.id],
  }),
}));

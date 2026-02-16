/**
 * Idempotency keys table — prevents duplicate write operations.
 *
 * Scoped per business so different tenants can reuse the same key string.
 * Stores the request hash (to detect mismatched payloads on retry) and
 * the original response snapshot (to replay the exact same response).
 *
 * Keys expire after 24 hours to prevent unbounded table growth.
 */
import { relations } from "drizzle-orm";
import {
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  varchar,
} from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";

export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    idempotency_key: varchar("idempotency_key", { length: 255 }).notNull(),
    endpoint: varchar("endpoint", { length: 255 }).notNull(),
    request_hash: varchar("request_hash", { length: 64 }).notNull(),
    response_status: integer("response_status").notNull(),
    response_body: text("response_body").notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    expires_at: timestamp("expires_at").notNull(),
  },
  (table) => ({
    // Each business can use a given idempotency key only once (within expiry window)
    uniqueBusinessKey: unique("uq_idempotency_business_key").on(
      table.business_id,
      table.idempotency_key
    ),
    businessIdx: index("idx_idempotency_business_id").on(table.business_id),
    expiresIdx: index("idx_idempotency_expires_at").on(table.expires_at),
  })
);

export const idempotencyKeysRelations = relations(idempotencyKeys, ({ one }) => ({
  business: one(businesses, {
    fields: [idempotencyKeys.business_id],
    references: [businesses.id],
  }),
}));

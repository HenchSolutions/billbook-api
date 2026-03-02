import {
  index,
  integer,
  pgTable,
  serial,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./users.schema.js";

/**
 * Password reset tokens (single-use).
 * Issued only after OTP verification and then consumed by /auth/password/reset.
 */
export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: serial("id").primaryKey(),
    user_id: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 hex hash of reset token (never store raw token). */
    token_hash: varchar("token_hash", { length: 64 }).notNull(),
    expires_at: timestamp("expires_at").notNull(),
    used_at: timestamp("used_at"),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    tokenHashUq: uniqueIndex("uq_password_reset_token_hash").on(table.token_hash),
    userIdIdx: index("idx_password_reset_user_id").on(table.user_id),
    expiresAtIdx: index("idx_password_reset_expires_at").on(table.expires_at),
    usedAtIdx: index("idx_password_reset_used_at").on(table.used_at),
  })
);

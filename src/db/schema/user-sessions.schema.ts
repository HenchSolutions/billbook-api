import {
  index,
  integer,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { users } from "./users.schema.js";

/** One row per signed-in device. */
export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    user_id: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** SHA-256 hex hash of the refresh token (never store the raw token). */
    refresh_token_hash: varchar("refresh_token_hash", { length: 64 }).notNull(),
    expires_at: timestamp("expires_at").notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    userIdx: index("idx_user_sessions_user_id").on(table.user_id),
    tokenHashUq: uniqueIndex("uq_user_sessions_refresh_token_hash").on(table.refresh_token_hash),
  })
);

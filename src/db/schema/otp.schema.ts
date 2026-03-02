import { index, integer, pgTable, serial, timestamp, varchar } from "drizzle-orm/pg-core";
import { users } from "./users.schema.js";

export const otpTokens = pgTable(
  "otp_tokens",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull(),
    otp: varchar("otp", { length: 6 }).notNull(),
    purpose: varchar("purpose", { length: 20 }).notNull(), // 'SIGNUP' | 'LOGIN' | 'RESET_PASSWORD'
    user_id: integer("user_id").references(() => users.id, { onDelete: "cascade" }),
    expires_at: timestamp("expires_at").notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    emailIdx: index("idx_otp_email").on(table.email),
    userIdIdx: index("idx_otp_user_id").on(table.user_id),
    expiresAtIdx: index("idx_otp_expires_at").on(table.expires_at),
  })
);

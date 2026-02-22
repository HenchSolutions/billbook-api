import { relations } from "drizzle-orm";
import { boolean, index, pgTable, serial, timestamp, varchar } from "drizzle-orm/pg-core";
import { businessUsers } from "./business.schema.js";

export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    password_hash: varchar("password_hash", { length: 255 }).notNull(),
    first_name: varchar("first_name", { length: 100 }),
    last_name: varchar("last_name", { length: 100 }),
    /**
     * WHY: Storing a SHA-256 hash (not the raw JWT) so a DB leak does not
     * expose usable refresh tokens. One active token per user — rotation
     * on every refresh call invalidates the previous token.
     */
    refresh_token_hash: varchar("refresh_token_hash", { length: 255 }),
    email_verified_at: timestamp("email_verified_at"),
    is_active: boolean("is_active").default(true).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
    updated_at: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => ({
    emailIdx: index("idx_users_email").on(table.email),
  })
);

export const usersRelations = relations(users, ({ many }) => ({
  businesses: many(businessUsers),
}));

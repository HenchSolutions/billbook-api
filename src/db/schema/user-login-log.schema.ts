import { relations } from "drizzle-orm";
import { boolean, index, integer, pgTable, serial, timestamp, varchar } from "drizzle-orm/pg-core";
import { users } from "./users.schema.js";

/** Log of each login attempt/success for audit and "last N logins" display. */
export const userLoginLog = pgTable(
  "user_login_log",
  {
    id: serial("id").primaryKey(),
    user_id: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    login_at: timestamp("login_at").defaultNow().notNull(),
    ip_address: varchar("ip_address", { length: 50 }),
    user_agent: varchar("user_agent", { length: 500 }),
    success: boolean("success").default(true).notNull(),
  },
  (table) => ({
    userIdx: index("idx_user_login_log_user_id").on(table.user_id),
    loginAtIdx: index("idx_user_login_log_login_at").on(table.login_at),
  })
);

export const userLoginLogRelations = relations(userLoginLog, ({ one }) => ({
  user: one(users, {
    fields: [userLoginLog.user_id],
    references: [users.id],
  }),
}));

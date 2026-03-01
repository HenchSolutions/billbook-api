import { relations } from "drizzle-orm";
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/pg-core";
import { businesses } from "./business.schema.js";
import { items } from "./items.schema.js";

/** Business-wise alerts (e.g. low stock). One unread LOW_STOCK per item when stock drops below threshold. */
export const alerts = pgTable(
  "alerts",
  {
    id: serial("id").primaryKey(),
    business_id: integer("business_id")
      .notNull()
      .references(() => businesses.id, { onDelete: "cascade" }),
    item_id: integer("item_id").references(() => items.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 50 }).notNull(),
    message: text("message").notNull(),
    is_read: boolean("is_read").default(false).notNull(),
    created_at: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => ({
    businessIdx: index("idx_alerts_business_id").on(table.business_id),
    itemIdx: index("idx_alerts_item_id").on(table.item_id),
    typeIdx: index("idx_alerts_type").on(table.type),
    unreadIdx: index("idx_alerts_business_unread").on(table.business_id, table.is_read),
  })
);

export const alertsRelations = relations(alerts, ({ one }) => ({
  business: one(businesses, {
    fields: [alerts.business_id],
    references: [businesses.id],
  }),
  item: one(items, {
    fields: [alerts.item_id],
    references: [items.id],
  }),
}));

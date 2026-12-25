import { and, desc, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { alerts } from "../../db/schema/index.js";

const ALERT_TYPE_LOW_STOCK = "LOW_STOCK";

export function dedupeUnreadLowStockAlerts<
  T extends {
    id: number;
    business_id: number;
    item_id: number | null;
    type: string;
    is_read: boolean;
  },
>(rows: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    if (row.type === ALERT_TYPE_LOW_STOCK && !row.is_read && row.item_id != null) {
      const key = `${row.business_id}:${row.item_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    out.push(row);
  }
  return out;
}

export class AlertRepository {
  async create(data: { businessId: number; itemId: number | null; type: string; message: string }) {
    const result = await db
      .insert(alerts)
      .values({
        business_id: data.businessId,
        item_id: data.itemId,
        type: data.type,
        message: data.message,
        is_read: false,
      })
      .returning();
    const row = result[0];
    if (!row) throw new Error("Alert insert did not return row");
    return row;
  }

  async listByBusiness(businessId: number, opts?: { unreadOnly?: boolean }) {
    const conditions = [eq(alerts.business_id, businessId)];
    if (opts?.unreadOnly) conditions.push(eq(alerts.is_read, false));
    const where = and(...conditions);
    const rows = await db
      .select()
      .from(alerts)
      .where(where)
      .orderBy(desc(alerts.created_at))
      .limit(200);
    return dedupeUnreadLowStockAlerts(rows);
  }

  async markAsRead(alertId: number, businessId: number) {
    const result = await db
      .update(alerts)
      .set({ is_read: true })
      .where(and(eq(alerts.id, alertId), eq(alerts.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }

  /** Bring the unread low-stock alert of an item up to date; false when there is none. */
  async updateUnreadLowStockMessage(businessId: number, itemId: number, message: string) {
    const result = await db
      .update(alerts)
      .set({ message })
      .where(
        and(
          eq(alerts.business_id, businessId),
          eq(alerts.item_id, itemId),
          eq(alerts.type, ALERT_TYPE_LOW_STOCK),
          eq(alerts.is_read, false)
        )
      )
      .returning({ id: alerts.id });
    return result.length > 0;
  }

  /** Auto-resolve when stock is back at/above minimum (or threshold removed). */
  async markUnreadLowStockAsReadForItem(businessId: number, itemId: number) {
    await db
      .update(alerts)
      .set({ is_read: true })
      .where(
        and(
          eq(alerts.business_id, businessId),
          eq(alerts.item_id, itemId),
          eq(alerts.type, ALERT_TYPE_LOW_STOCK),
          eq(alerts.is_read, false)
        )
      );
  }

  async listUnreadLowStockItemIds(businessId: number): Promise<number[]> {
    const rows = await db
      .select({ itemId: alerts.item_id })
      .from(alerts)
      .where(
        and(
          eq(alerts.business_id, businessId),
          eq(alerts.type, ALERT_TYPE_LOW_STOCK),
          eq(alerts.is_read, false)
        )
      );
    const ids = new Set<number>();
    for (const row of rows) {
      if (row.itemId != null) ids.add(row.itemId);
    }
    return [...ids];
  }
}

export const alertRepository = new AlertRepository();
export { ALERT_TYPE_LOW_STOCK };

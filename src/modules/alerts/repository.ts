import { and, desc, eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { alerts } from "../../db/schema/index.js";

const ALERT_TYPE_LOW_STOCK = "LOW_STOCK";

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
    return db.select().from(alerts).where(where).orderBy(desc(alerts.created_at)).limit(200);
  }

  async markAsRead(alertId: number, businessId: number) {
    const result = await db
      .update(alerts)
      .set({ is_read: true })
      .where(and(eq(alerts.id, alertId), eq(alerts.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }

  async hasUnreadLowStockForItem(businessId: number, itemId: number) {
    const result = await db
      .select({ id: alerts.id })
      .from(alerts)
      .where(
        and(
          eq(alerts.business_id, businessId),
          eq(alerts.item_id, itemId),
          eq(alerts.type, ALERT_TYPE_LOW_STOCK),
          eq(alerts.is_read, false)
        )
      )
      .limit(1);
    return result.length > 0;
  }
}

export const alertRepository = new AlertRepository();
export { ALERT_TYPE_LOW_STOCK };

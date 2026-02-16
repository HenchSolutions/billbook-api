import { eq, and } from "drizzle-orm";
import { db } from "../../db/client.js";
import { plans, subscriptions } from "../../db/schema/index.js";

export class SubscriptionRepository {
  async getPlans() {
    return db.select().from(plans).where(eq(plans.is_active, true));
  }

  async getFreePlan() {
    const result = await db
      .select()
      .from(plans)
      .where(and(eq(plans.name, "Free"), eq(plans.is_active, true)))
      .limit(1);
    return result[0];
  }

  async getPlanById(planId: number) {
    const result = await db.select().from(plans).where(eq(plans.id, planId)).limit(1);
    return result[0];
  }

  async getSubscriptionByBusiness(businessId: number) {
    const result = await db
      .select()
      .from(subscriptions)
      .where(and(eq(subscriptions.business_id, businessId), eq(subscriptions.status, "ACTIVE")))
      .limit(1);
    return result[0];
  }

  async createSubscription(data: {
    businessId: number;
    planId: number;
    status: string;
    startDate: Date;
    endDate: Date;
  }) {
    const result = await db
      .insert(subscriptions)
      .values({
        business_id: data.businessId,
        plan_id: data.planId,
        status: data.status,
        start_date: data.startDate,
        end_date: data.endDate,
        invoices_this_month: 0,
      })
      .returning();
    return result[0];
  }

  async updateSubscription(id: number, data: Partial<typeof subscriptions.$inferInsert>) {
    const result = await db
      .update(subscriptions)
      .set({ ...data, updated_at: new Date() })
      .where(eq(subscriptions.id, id))
      .returning();
    return result[0];
  }

  async incrementInvoiceCount(businessId: number) {
    const subscription = await this.getSubscriptionByBusiness(businessId);
    if (!subscription) return null;

    const result = await db
      .update(subscriptions)
      .set({
        invoices_this_month: (subscription.invoices_this_month ?? 0) + 1,
        updated_at: new Date(),
      })
      .where(eq(subscriptions.id, subscription.id))
      .returning();
    return result[0];
  }
}

export const subscriptionRepository = new SubscriptionRepository();

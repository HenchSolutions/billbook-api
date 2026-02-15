import { eq, and, sql } from "drizzle-orm";
import { db } from "../../db/client";
import { businesses, businessUsers, users, invoices, products, parties } from "../../db/schema";
import { BaseRepository } from "../../utils/base-repository";

export class BusinessRepository extends BaseRepository<typeof businesses> {
  constructor() {
    super(db, businesses, businesses.id);
  }

  async getBusinessUsers(businessId: number) {
    const result = await db
      .select({
        id: businessUsers.id,
        businessId: businessUsers.business_id,
        userId: businessUsers.user_id,
        role: businessUsers.role,
        email: users.email,
        firstName: users.first_name,
        lastName: users.last_name,
        isActive: businessUsers.is_active,
        createdAt: businessUsers.created_at,
      })
      .from(businessUsers)
      .innerJoin(users, eq(businessUsers.user_id, users.id))
      .where(eq(businessUsers.business_id, businessId));

    return result;
  }

  async getBusinessMetrics(businessId: number) {
    // Get invoice count and amount
    const invoiceMetrics = await db
      .select({
        totalInvoices: sql<number>`COUNT(DISTINCT ${invoices.id})`,
        totalAmount: sql<string>`SUM(CAST(${invoices.total_amount} AS numeric))`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, "FINAL"),
          eq(invoices.is_deleted, false)
        )
      );

    // Get product count
    const productMetrics = await db
      .select({
        totalProducts: sql<number>`COUNT(DISTINCT ${products.id})`,
      })
      .from(products)
      .where(and(eq(products.business_id, businessId), eq(products.is_deleted, false)));

    // Get party count
    const partyMetrics = await db
      .select({
        totalParties: sql<number>`COUNT(DISTINCT ${parties.id})`,
      })
      .from(parties)
      .where(and(eq(parties.business_id, businessId), eq(parties.is_deleted, false)));

    return {
      invoices: invoiceMetrics[0],
      products: productMetrics[0],
      parties: partyMetrics[0],
    };
  }
}

export const businessRepository = new BusinessRepository();

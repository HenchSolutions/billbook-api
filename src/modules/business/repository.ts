import { eq, and, sql, desc, gte } from "drizzle-orm";
import { db } from "../../db/client.js";
import {
  businesses,
  businessUsers,
  users,
  invoices,
  products,
  parties,
  invoiceItems,
} from "../../db/schema/index.js";
import { BaseRepository } from "../../utils/base-repository.js";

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
        totalPaid: sql<string>`SUM(CAST(${invoices.paid_amount} AS numeric))`,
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

  async getRevenueByMonth(businessId: number, months: number = 12) {
    const monthsAgo = new Date();
    monthsAgo.setMonth(monthsAgo.getMonth() - months);

    const revenue = await db
      .select({
        month: sql<string>`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`,
        revenue: sql<string>`SUM(CAST(${invoices.total_amount} AS numeric))`,
        invoiceCount: sql<number>`COUNT(DISTINCT ${invoices.id})`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, "FINAL"),
          eq(invoices.is_deleted, false),
          gte(invoices.invoice_date, monthsAgo)
        )
      )
      .groupBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`)
      .orderBy(sql`TO_CHAR(${invoices.invoice_date}, 'YYYY-MM')`);

    return revenue;
  }

  async getTopProducts(businessId: number, limit: number = 5) {
    const topProducts = await db
      .select({
        productId: products.id,
        productName: products.name,
        totalRevenue: sql<string>`SUM(CAST(${invoiceItems.line_total} AS numeric))`,
        totalQuantity: sql<string>`SUM(CAST(${invoiceItems.quantity} AS numeric))`,
      })
      .from(invoiceItems)
      .innerJoin(invoices, eq(invoiceItems.invoice_id, invoices.id))
      .innerJoin(products, eq(invoiceItems.product_id, products.id))
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, "FINAL"),
          eq(invoices.is_deleted, false)
        )
      )
      .groupBy(products.id, products.name)
      .orderBy(desc(sql`SUM(CAST(${invoiceItems.line_total} AS numeric))`))
      .limit(limit);

    return topProducts;
  }

  async getTopCustomers(businessId: number, limit: number = 5) {
    const topCustomers = await db
      .select({
        partyId: parties.id,
        partyName: parties.name,
        totalRevenue: sql<string>`SUM(CAST(${invoices.total_amount} AS numeric))`,
        invoiceCount: sql<number>`COUNT(DISTINCT ${invoices.id})`,
      })
      .from(invoices)
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, "FINAL"),
          eq(invoices.is_deleted, false)
        )
      )
      .groupBy(parties.id, parties.name)
      .orderBy(desc(sql`SUM(CAST(${invoices.total_amount} AS numeric))`))
      .limit(limit);

    return topCustomers;
  }

  async getInvoiceStatusBreakdown(businessId: number) {
    const statusBreakdown = await db
      .select({
        status: invoices.status,
        count: sql<number>`COUNT(DISTINCT ${invoices.id})`,
        totalAmount: sql<string>`SUM(CAST(${invoices.total_amount} AS numeric))`,
      })
      .from(invoices)
      .where(and(eq(invoices.business_id, businessId), eq(invoices.is_deleted, false)))
      .groupBy(invoices.status);

    return statusBreakdown;
  }

  async getPaymentStatusBreakdown(businessId: number) {
    const paymentStatus = await db
      .select({
        status: sql<string>`CASE 
          WHEN ${invoices.paid_amount} >= ${invoices.total_amount} THEN 'PAID'
          WHEN ${invoices.paid_amount} > 0 THEN 'PARTIAL'
          ELSE 'UNPAID'
        END`,
        count: sql<number>`COUNT(DISTINCT ${invoices.id})`,
        totalAmount: sql<string>`SUM(CAST(${invoices.total_amount} AS numeric))`,
        totalPaid: sql<string>`SUM(CAST(${invoices.paid_amount} AS numeric))`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.status, "FINAL"),
          eq(invoices.is_deleted, false)
        )
      ).groupBy(sql`CASE 
        WHEN ${invoices.paid_amount} >= ${invoices.total_amount} THEN 'PAID'
        WHEN ${invoices.paid_amount} > 0 THEN 'PARTIAL'
        ELSE 'UNPAID'
      END`);

    return paymentStatus;
  }

  async getRecentInvoices(businessId: number, limit: number = 10) {
    const recentInvoices = await db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoice_number,
        invoiceDate: invoices.invoice_date,
        partyName: parties.name,
        totalAmount: invoices.total_amount,
        paidAmount: invoices.paid_amount,
        status: invoices.status,
      })
      .from(invoices)
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(and(eq(invoices.business_id, businessId), eq(invoices.is_deleted, false)))
      .orderBy(desc(invoices.invoice_date))
      .limit(limit);

    return recentInvoices;
  }
}

export const businessRepository = new BusinessRepository();

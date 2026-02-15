import { eq, and, gte, lte, sql, desc } from "drizzle-orm";
import { db } from "../../db/client";
import { invoices, invoiceItems, parties, products } from "../../db/schema";

export class ReportingRepository {
  async getSalesReport(businessId: number, startDate: Date, endDate: Date, limit: number = 500) {
    const result = await db
      .select({
        date: invoices.invoice_date,
        invoiceNumber: invoices.invoice_number,
        partyName: parties.name,
        totalAmount: invoices.total_amount,
        totalTax: invoices.total_tax,
        paidAmount: invoices.paid_amount,
        status: invoices.status,
      })
      .from(invoices)
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          gte(invoices.invoice_date, startDate),
          lte(invoices.invoice_date, endDate),
          eq(invoices.status, "FINAL")
        )
      )
      .orderBy(desc(invoices.invoice_date))
      .limit(limit);

    return result;
  }

  async getPartyOutstandingReport(businessId: number) {
    const result = await db
      .select({
        partyId: parties.id,
        partyName: parties.name,
        type: parties.type,
        totalInvoiced: sql`COALESCE(SUM(CAST(${invoices.total_amount} AS numeric)), 0)`,
        totalPaid: sql`COALESCE(SUM(CAST(${invoices.paid_amount} AS numeric)), 0)`,
        outstanding: sql`COALESCE(SUM(CAST(${invoices.total_amount} AS numeric)), 0) - COALESCE(SUM(CAST(${invoices.paid_amount} AS numeric)), 0)`,
      })
      .from(parties)
      .leftJoin(
        invoices,
        and(
          eq(invoices.party_id, parties.id),
          eq(invoices.status, "FINAL"),
          eq(invoices.is_deleted, false)
        )
      )
      .where(and(eq(parties.business_id, businessId), eq(parties.is_deleted, false)))
      .groupBy(parties.id, parties.name, parties.type);

    return result;
  }

  async getProductSalesReport(businessId: number, startDate: Date, endDate: Date) {
    const result = await db
      .select({
        productId: products.id,
        productName: products.name,
        unit: products.unit,
        totalQuantity: sql`SUM(CAST(${invoiceItems.quantity} AS numeric))`,
        totalAmount: sql`SUM(CAST(${invoiceItems.line_total} AS numeric))`,
        avgPrice: sql`AVG(CAST(${invoiceItems.unit_price} AS numeric))`,
      })
      .from(invoiceItems)
      .innerJoin(products, eq(invoiceItems.product_id, products.id))
      .innerJoin(
        invoices,
        and(eq(invoiceItems.invoice_id, invoices.id), eq(invoices.status, "FINAL"))
      )
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          gte(invoices.invoice_date, startDate),
          lte(invoices.invoice_date, endDate)
        )
      )
      .groupBy(products.id, products.name, products.unit);

    return result;
  }
}

export const reportingRepository = new ReportingRepository();

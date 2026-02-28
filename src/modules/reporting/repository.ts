import { eq, and, gte, lte, sql, desc } from "drizzle-orm";
import { db } from "../../db/client.js";
import { invoices, invoiceItems, items, parties } from "../../db/schema/index.js";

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

  async getItemSalesReport(businessId: number, startDate: Date, endDate: Date) {
    const result = await db
      .select({
        itemId: items.id,
        itemName: items.name,
        unit: items.unit,
        totalQuantity: sql`SUM(CAST(${invoiceItems.quantity} AS numeric))`,
        totalAmount: sql`SUM(CAST(${invoiceItems.line_total} AS numeric))`,
        avgPrice: sql`AVG(CAST(${invoiceItems.unit_price} AS numeric))`,
      })
      .from(invoiceItems)
      .innerJoin(items, eq(invoiceItems.item_id, items.id))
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
      .groupBy(items.id, items.name, items.unit);

    return result;
  }
}

export const reportingRepository = new ReportingRepository();

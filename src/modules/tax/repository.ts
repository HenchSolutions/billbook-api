import { eq, and, gte, lte, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { invoices } from "../../db/schema/index.js";

export class TaxRepository {
  async getGSTSummary(businessId: number, startDate: Date, endDate: Date) {
    const result = await db
      .select({
        month: sql`DATE_TRUNC('month', ${invoices.invoice_date})`,
        cgst: sql`COALESCE(SUM(CAST(${invoices.cgst_amount} AS numeric)), 0)`,
        sgst: sql`COALESCE(SUM(CAST(${invoices.sgst_amount} AS numeric)), 0)`,
        igst: sql`COALESCE(SUM(CAST(${invoices.igst_amount} AS numeric)), 0)`,
        totalTax: sql`COALESCE(SUM(CAST(${invoices.total_tax} AS numeric)), 0)`,
        totalAmount: sql`COALESCE(SUM(CAST(${invoices.total_amount} AS numeric)), 0)`,
        invoiceCount: sql`COUNT(${invoices.id})`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          eq(invoices.status, "FINAL"),
          gte(invoices.invoice_date, startDate),
          lte(invoices.invoice_date, endDate)
        )
      )
      .groupBy(sql`DATE_TRUNC('month', ${invoices.invoice_date})`)
      .orderBy(sql`DATE_TRUNC('month', ${invoices.invoice_date})`);

    return result;
  }

  async getItemizedTaxBreakdown(businessId: number, startDate: Date, endDate: Date) {
    const result = await db
      .select({
        invoiceId: invoices.id,
        invoiceNumber: invoices.invoice_number,
        invoiceDate: invoices.invoice_date,
        cgstAmount: invoices.cgst_amount,
        sgstAmount: invoices.sgst_amount,
        igstAmount: invoices.igst_amount,
        totalTax: invoices.total_tax,
        totalAmount: invoices.total_amount,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          eq(invoices.status, "FINAL"),
          gte(invoices.invoice_date, startDate),
          lte(invoices.invoice_date, endDate)
        )
      );

    return result;
  }
}

export const taxRepository = new TaxRepository();

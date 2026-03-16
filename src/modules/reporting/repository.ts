import { eq, and, gte, lte, sql, desc, inArray } from "drizzle-orm";
import {
  INVOICE_STATUS_FINAL,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
} from "../../constants/invoice.js";
import { db } from "../../db/client.js";
import { invoices, invoiceItems, items, parties } from "../../db/schema/index.js";

export class ReportingRepository {
  /**
   * Sales report: only SALE_INVOICE and SALE_RETURN. Amounts for SALE_RETURN are negated
   * so summary totals are net sales (sales minus returns).
   */
  async getSalesReport(businessId: number, startDate: Date, endDate: Date, limit: number = 500) {
    const result = await db
      .select({
        date: invoices.invoice_date,
        invoiceNumber: invoices.invoice_number,
        invoiceType: invoices.invoice_type,
        partyName: parties.name,
        totalAmount: sql<string>`(
          CASE WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN}
          THEN -CAST(${invoices.total_amount} AS numeric)
          ELSE CAST(${invoices.total_amount} AS numeric)
          END
        )`.as("total_amount"),
        totalTax: sql<string>`(
          CASE WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN}
          THEN -CAST(${invoices.total_tax} AS numeric)
          ELSE CAST(${invoices.total_tax} AS numeric)
          END
        )`.as("total_tax"),
        paidAmount: invoices.paid_amount,
        status: invoices.status,
      })
      .from(invoices)
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          inArray(invoices.invoice_type, [INVOICE_TYPE_SALE_INVOICE, INVOICE_TYPE_SALE_RETURN]),
          gte(invoices.invoice_date, startDate),
          lte(invoices.invoice_date, endDate),
          eq(invoices.status, INVOICE_STATUS_FINAL)
        )
      )
      .orderBy(desc(invoices.invoice_date))
      .limit(limit);

    return result;
  }

  /**
   * Item-wise net sales: only SALE_INVOICE and SALE_RETURN. Quantities and amounts
   * for SALE_RETURN are subtracted so totals are net (sales minus returns).
   */
  async getItemSalesReport(businessId: number, startDate: Date, endDate: Date) {
    const result = await db
      .select({
        itemId: items.id,
        itemName: items.name,
        unit: items.unit,
        totalQuantity: sql<string>`SUM(
          CASE WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN}
          THEN -CAST(${invoiceItems.quantity} AS numeric)
          ELSE CAST(${invoiceItems.quantity} AS numeric)
          END
        )`.as("total_quantity"),
        totalAmount: sql<string>`SUM(
          CASE WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN}
          THEN -CAST(${invoiceItems.line_total} AS numeric)
          ELSE CAST(${invoiceItems.line_total} AS numeric)
          END
        )`.as("total_amount"),
        avgPrice: sql<string>`(
          SUM(CASE WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN}
            THEN -CAST(${invoiceItems.line_total} AS numeric)
            ELSE CAST(${invoiceItems.line_total} AS numeric)
          END)
          / NULLIF(SUM(CASE WHEN ${invoices.invoice_type} = ${INVOICE_TYPE_SALE_RETURN}
            THEN -CAST(${invoiceItems.quantity} AS numeric)
            ELSE CAST(${invoiceItems.quantity} AS numeric)
          END), 0)
        )`.as("avg_price"),
      })
      .from(invoiceItems)
      .innerJoin(items, eq(invoiceItems.item_id, items.id))
      .innerJoin(
        invoices,
        and(
          eq(invoiceItems.invoice_id, invoices.id),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          inArray(invoices.invoice_type, [INVOICE_TYPE_SALE_INVOICE, INVOICE_TYPE_SALE_RETURN])
        )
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

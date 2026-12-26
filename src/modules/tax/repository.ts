import { and, eq, gte, inArray, lte, sql, type AnyColumn } from "drizzle-orm";
import {
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
} from "../../constants/index.js";
import { db } from "../../db/client.js";
import { invoices, parties } from "../../db/schema/index.js";

const RETURN_TYPES = [INVOICE_TYPE_SALE_RETURN, INVOICE_TYPE_PURCHASE_RETURN] as const;

/** Returns reduce the tax of the documents they reverse, so their amounts count as negative. */
const signed = (column: AnyColumn) =>
  sql<string>`CASE WHEN ${inArray(invoices.invoice_type, [...RETURN_TYPES])} THEN -CAST(${column} AS numeric) ELSE CAST(${column} AS numeric) END`;
const signedSum = (column: AnyColumn) => sql<string>`COALESCE(SUM(${signed(column)}), 0)`;

const finalInPeriod = (businessId: number, startDate: Date, endDate: Date) => [
  eq(invoices.business_id, businessId),
  eq(invoices.is_deleted, false),
  eq(invoices.status, "FINAL"),
  gte(invoices.invoice_date, startDate),
  lte(invoices.invoice_date, endDate),
];

export class TaxRepository {
  /** `OUTPUT`: GST charged on sales. `INPUT`: GST paid on purchases. Never add the two together. */
  async getGSTSummary(
    businessId: number,
    startDate: Date,
    endDate: Date,
    side: "OUTPUT" | "INPUT"
  ) {
    const types =
      side === "OUTPUT"
        ? [INVOICE_TYPE_SALE_INVOICE, INVOICE_TYPE_SALE_RETURN]
        : [INVOICE_TYPE_PURCHASE_INVOICE, INVOICE_TYPE_PURCHASE_RETURN];

    return db
      .select({
        month: sql`DATE_TRUNC('month', ${invoices.invoice_date})`,
        cgst: signedSum(invoices.cgst_amount),
        sgst: signedSum(invoices.sgst_amount),
        igst: signedSum(invoices.igst_amount),
        totalTax: signedSum(invoices.total_tax),
        totalAmount: signedSum(invoices.total_amount),
        invoiceCount: sql`COUNT(${invoices.id})`,
      })
      .from(invoices)
      .where(
        and(...finalInPeriod(businessId, startDate, endDate), inArray(invoices.invoice_type, types))
      )
      .groupBy(sql`DATE_TRUNC('month', ${invoices.invoice_date})`)
      .orderBy(sql`DATE_TRUNC('month', ${invoices.invoice_date})`);
  }

  async getItemizedTaxBreakdown(businessId: number, startDate: Date, endDate: Date) {
    return db
      .select({
        invoiceId: invoices.id,
        invoiceNumber: invoices.invoice_number,
        invoiceType: invoices.invoice_type,
        partyName: parties.name,
        partyGstin: parties.gstin,
        invoiceDate: invoices.invoice_date,
        taxableAmount: signed(invoices.sub_total),
        cgstAmount: signed(invoices.cgst_amount),
        sgstAmount: signed(invoices.sgst_amount),
        igstAmount: signed(invoices.igst_amount),
        totalTax: signed(invoices.total_tax),
        totalAmount: signed(invoices.total_amount),
      })
      .from(invoices)
      .leftJoin(parties, eq(invoices.party_id, parties.id))
      .where(and(...finalInPeriod(businessId, startDate, endDate)))
      .orderBy(invoices.invoice_date, invoices.id);
  }
}

export const taxRepository = new TaxRepository();

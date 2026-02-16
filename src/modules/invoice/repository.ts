import { eq, and, desc, sql, gte, lte, count } from "drizzle-orm";
import { db } from "../../db/client.js";
import { invoices, invoiceItems, payments } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { moneyAdd } from "../../utils/money.js";

export class InvoiceRepository extends BaseRepository<typeof invoices> {
  constructor() {
    super(db, invoices, invoices.id);
  }

  protected defaultScope() {
    return eq(invoices.is_deleted, false);
  }

  async createInvoice(
    data: {
      businessId: number;
      partyId: number;
      invoiceNumber: string;
      invoiceDate: Date;
      dueDate: Date | null;
      subTotal: string;
      discountAmount: string;
      discountPercent: string;
      gstTax: { cgst: string; sgst: string; igst: string };
      totalAmount: string;
      notes: string | null;
      createdBy: number;
    },
    tx?: DrizzleTx
  ) {
    // WHY: Decimal-safe GST sum avoids float precision loss on financial amounts
    const totalGst = moneyAdd(moneyAdd(data.gstTax.cgst, data.gstTax.sgst), data.gstTax.igst);

    const exec = this.executor(tx);
    const result = await exec
      .insert(invoices)
      .values({
        business_id: data.businessId,
        party_id: data.partyId,
        invoice_number: data.invoiceNumber,
        invoice_date: data.invoiceDate,
        due_date: data.dueDate,
        status: "DRAFT",
        sub_total: data.subTotal,
        discount_amount: data.discountAmount,
        discount_percent: data.discountPercent,
        cgst_amount: data.gstTax.cgst,
        sgst_amount: data.gstTax.sgst,
        igst_amount: data.gstTax.igst,
        total_tax: totalGst,
        total_amount: data.totalAmount,
        paid_amount: "0",
        notes: data.notes,
        created_by: data.createdBy,
      })
      .returning();

    return result[0];
  }

  async createInvoiceItem(
    data: {
      invoiceId: number;
      productId: number;
      quantity: string;
      unitPrice: string;
      discountPercent: string;
      discountAmount: string;
      lineTotal: string;
      tax: {
        cgstRate: string;
        sgstRate: string;
        igstRate: string;
        cgstAmount: string;
        sgstAmount: string;
        igstAmount: string;
      };
    },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .insert(invoiceItems)
      .values({
        invoice_id: data.invoiceId,
        product_id: data.productId,
        quantity: data.quantity,
        unit_price: data.unitPrice,
        discount_percent: data.discountPercent,
        discount_amount: data.discountAmount,
        line_total: data.lineTotal,
        cgst_rate: data.tax.cgstRate,
        sgst_rate: data.tax.sgstRate,
        igst_rate: data.tax.igstRate,
        cgst_amount: data.tax.cgstAmount,
        sgst_amount: data.tax.sgstAmount,
        igst_amount: data.tax.igstAmount,
      })
      .returning();

    return result[0];
  }

  async getInvoiceByIdAndBusiness(id: number, businessId: number) {
    return this.findOne([eq(invoices.id, id), eq(invoices.business_id, businessId)]);
  }

  async getInvoiceWithItems(id: number) {
    const result = await db.query.invoices.findFirst({
      where: and(eq(invoices.id, id), eq(invoices.is_deleted, false)),
      with: {
        items: true,
        payments: true,
      },
    });

    return result || null;
  }

  async getInvoicesByBusiness(
    businessId: number,
    filters?: {
      status?: string;
      startDate?: Date;
      endDate?: Date;
      limit?: number;
      offset?: number;
    }
  ) {
    // Build where conditions
    const conditions = [eq(invoices.business_id, businessId), eq(invoices.is_deleted, false)];

    if (filters?.status) {
      conditions.push(eq(invoices.status, filters.status));
    }

    if (filters?.startDate && filters?.endDate) {
      conditions.push(gte(invoices.invoice_date, filters.startDate));
      conditions.push(lte(invoices.invoice_date, filters.endDate));
    }

    const whereClause = and(...conditions);

    const [rows, totalResult] = await Promise.all([
      db
        .select()
        .from(invoices)
        .where(whereClause)
        .orderBy(desc(invoices.invoice_date))
        .limit(filters?.limit ?? 100)
        .offset(filters?.offset ?? 0),
      db.select({ total: count() }).from(invoices).where(whereClause),
    ]);

    return { invoices: rows, total: totalResult[0]?.total ?? 0 };
  }

  async finalizeInvoice(id: number, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const result = await exec
      .update(invoices)
      .set({
        status: "FINAL",
        finalized_at: new Date(),
        updated_at: new Date(),
      })
      .where(eq(invoices.id, id))
      .returning();

    return result[0];
  }

  async recordPayment(
    invoiceId: number,
    amount: string,
    paymentMethod: string,
    referenceNumber?: string,
    notes?: string,
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .insert(payments)
      .values({
        invoice_id: invoiceId,
        amount,
        payment_method: paymentMethod,
        reference_number: referenceNumber,
        notes,
      })
      .returning();

    return result[0];
  }

  async updateInvoicePaidAmount(invoiceId: number, paidAmount: string, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const result = await exec
      .update(invoices)
      .set({
        paid_amount: paidAmount,
        updated_at: new Date(),
      })
      .where(eq(invoices.id, invoiceId))
      .returning();

    return result[0];
  }

  /**
   * Generate the next invoice number scoped by (business, financial_year).
   * Numbers reset at FY rollover: INV-000001, INV-000002, etc.
   * The unique constraint on (business_id, financial_year, invoice_number)
   * prevents collisions even under concurrent inserts.
   */
  async getNextInvoiceNumber(businessId: number, financialYear: string): Promise<string> {
    const result = await db
      .select({
        maxNumber: sql`CAST(SUBSTRING(${invoices.invoice_number}, '[0-9]+$') AS INTEGER)`,
      })
      .from(invoices)
      .where(and(eq(invoices.business_id, businessId), eq(invoices.financial_year, financialYear)))
      .orderBy(desc(invoices.id))
      .limit(1);

    const lastNumber = (result[0]?.maxNumber as number) || 0;
    return `INV-${String(lastNumber + 1).padStart(6, "0")}`;
  }

  /**
   * Cancels an invoice by setting status to CANCELLED and marking as deleted.
   * Per Swagger spec: DRAFT invoices are cancelled directly.
   * FINAL invoices cannot be cancelled (enforced in service layer).
   */
  async deleteInvoice(id: number, tx?: DrizzleTx) {
    return this.update(
      id,
      {
        status: "CANCELLED",
        is_deleted: true,
        deleted_at: new Date(),
        updated_at: new Date(),
      },
      tx
    );
  }
}

export const invoiceRepository = new InvoiceRepository();

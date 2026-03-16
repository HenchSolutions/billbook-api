import { eq, and, desc, sql, gte, lte, count, or, ilike } from "drizzle-orm";
import { INVOICE_STATUS_CANCELLED, INVOICE_STATUS_FINAL } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { invoices, parties, payments } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { likePattern } from "../../utils/search.js";

export class InvoiceRepository extends BaseRepository<typeof invoices> {
  constructor() {
    super(db, invoices, invoices.id);
  }

  protected defaultScope() {
    return eq(invoices.is_deleted, false);
  }

  async getInvoiceWithItems(id: number) {
    const result = await db.query.invoices.findFirst({
      where: and(eq(invoices.id, id), eq(invoices.is_deleted, false)),
      with: {
        party: true,
        items: {
          with: {
            item: true,
            stockEntry: true,
          },
        },
        payments: true,
      },
    });

    return result || null;
  }

  async getInvoicesByBusiness(
    businessId: number,
    filters?: {
      status?: string;
      invoiceType?: string;
      partyId?: number;
      startDate?: Date;
      endDate?: Date;
      search?: string;
      limit?: number;
      offset?: number;
    }
  ) {
    const conditions = [eq(invoices.business_id, businessId), eq(invoices.is_deleted, false)];

    if (filters?.status) {
      conditions.push(eq(invoices.status, filters.status));
    }
    if (filters?.invoiceType) {
      conditions.push(eq(invoices.invoice_type, filters.invoiceType));
    }
    if (filters?.partyId != null) {
      conditions.push(eq(invoices.party_id, filters.partyId));
    }
    if (filters?.startDate) {
      conditions.push(gte(invoices.invoice_date, filters.startDate));
    }
    if (filters?.endDate) {
      conditions.push(lte(invoices.invoice_date, filters.endDate));
    }

    const searchTerm =
      filters?.search != null && filters.search.trim() !== "" ? filters.search.trim() : null;
    if (searchTerm != null) {
      const pattern = likePattern(searchTerm);
      const searchCondition = or(
        ilike(invoices.invoice_number, pattern),
        ilike(parties.name, pattern)
      );
      if (searchCondition) conditions.push(searchCondition);
    }

    const whereClause = and(...conditions);
    const limit = filters?.limit ?? 100;
    const offset = filters?.offset ?? 0;

    if (searchTerm != null) {
      const [rows, totalResult] = await Promise.all([
        db
          .select({
            invoice: invoices,
            party: parties,
          })
          .from(invoices)
          .innerJoin(parties, eq(invoices.party_id, parties.id))
          .where(whereClause)
          .orderBy(desc(invoices.invoice_date))
          .limit(limit)
          .offset(offset),
        db
          .select({ total: count() })
          .from(invoices)
          .innerJoin(parties, eq(invoices.party_id, parties.id))
          .where(whereClause),
      ]);
      const invoicesWithParty = rows.map((r) => ({ ...r.invoice, party: r.party }));
      return { invoices: invoicesWithParty, total: totalResult[0]?.total ?? 0 };
    }

    const [rows, totalResult] = await Promise.all([
      db.query.invoices.findMany({
        where: whereClause,
        with: { party: true },
        orderBy: desc(invoices.invoice_date),
        limit,
        offset,
      }),
      db.select({ total: count() }).from(invoices).where(whereClause),
    ]);

    return { invoices: rows, total: totalResult[0]?.total ?? 0 };
  }

  async finalizeInvoice(id: number, tx?: DrizzleTx, opts?: { updatedIp?: string }) {
    const exec = this.executor(tx);
    const result = await exec
      .update(invoices)
      .set({
        status: INVOICE_STATUS_FINAL,
        finalized_at: new Date(),
        storage_path: null,
        updated_at: new Date(),
        updated_ip: opts?.updatedIp ?? undefined,
      })
      .where(eq(invoices.id, id))
      .returning();

    return result[0];
  }

  async recordPayment(
    businessId: number,
    partyId: number,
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
        business_id: businessId,
        party_id: partyId,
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
        storage_path: null,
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
  async getNextInvoiceNumber(
    businessId: number,
    financialYear: string,
    opts?: { prefix?: string; sequenceStart?: number }
  ): Promise<string> {
    const result = await db
      .select({
        maxNumber: sql`CAST(SUBSTRING(${invoices.invoice_number}, '[0-9]+$') AS INTEGER)`,
      })
      .from(invoices)
      .where(and(eq(invoices.business_id, businessId), eq(invoices.financial_year, financialYear)))
      .orderBy(desc(invoices.id))
      .limit(1);

    const rawPrefix = (opts?.prefix ?? "INV").trim() || "INV";
    const prefix = rawPrefix.endsWith("-") ? rawPrefix.slice(0, -1) : rawPrefix;
    const sequenceStart = Math.max(1, Number(opts?.sequenceStart ?? 1) || 1);

    const maxNumber = result[0]?.maxNumber as number | null | undefined;
    const lastNumber = maxNumber == null ? sequenceStart - 1 : maxNumber;
    return `${prefix}-${String(lastNumber + 1).padStart(6, "0")}`;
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
        status: INVOICE_STATUS_CANCELLED,
        is_deleted: true,
        deleted_at: new Date(),
        storage_path: null,
        updated_at: new Date(),
      },
      tx
    );
  }
}

export const invoiceRepository = new InvoiceRepository();

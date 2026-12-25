import { and, count, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { INVOICE_STATUS_CANCELLED, INVOICE_STATUS_FINAL } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { invoices, parties } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { likePattern } from "../../utils/search.js";
import {
  formatNextSequencedNumber,
  normalizeDocumentPrefix,
} from "../../utils/sequenced-document-number.js";

export class InvoiceRepository extends BaseRepository<typeof invoices> {
  constructor() {
    super(db, invoices, invoices.id);
  }

  /** Active rows, plus cancelled drafts (legacy rows may still have `is_deleted` set from older cancel behaviour). */
  protected defaultScope() {
    return or(eq(invoices.is_deleted, false), eq(invoices.status, INVOICE_STATUS_CANCELLED));
  }

  async getInvoiceWithItems(id: number) {
    const result = await db.query.invoices.findFirst({
      where: and(
        eq(invoices.id, id),
        or(eq(invoices.is_deleted, false), eq(invoices.status, INVOICE_STATUS_CANCELLED))
      ),
      with: {
        party: true,
        businessBankAccount: true,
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
      invoiceTypesIn?: readonly string[];
      partyId?: number;
      startDate?: Date;
      endDate?: Date;
      search?: string;
      limit?: number;
      offset?: number;
    }
  ) {
    const conditions = [
      eq(invoices.business_id, businessId),
      or(eq(invoices.is_deleted, false), eq(invoices.status, INVOICE_STATUS_CANCELLED)),
    ];

    if (filters?.status) {
      conditions.push(eq(invoices.status, filters.status));
    }
    if (filters?.invoiceType) {
      conditions.push(eq(invoices.invoice_type, filters.invoiceType));
    } else if (filters?.invoiceTypesIn && filters.invoiceTypesIn.length > 0) {
      conditions.push(inArray(invoices.invoice_type, [...filters.invoiceTypesIn]));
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
    // Drafts and cancelled bills are not money owed, so they only count when filtered for.
    const counted = eq(invoices.status, filters?.status ?? INVOICE_STATUS_FINAL);
    const due = sql`greatest(${invoices.total_amount} - coalesce(${invoices.paid_amount}, 0), 0)`;
    const totalsSelection = {
      total: count(),
      billed: sql<string>`coalesce(sum(${invoices.total_amount}) filter (where ${counted}), 0.00)::text`,
      collected: sql<string>`coalesce(sum(${invoices.paid_amount}) filter (where ${counted}), 0.00)::text`,
      outstanding: sql<string>`coalesce(sum(${due}) filter (where ${counted} and ${invoices.status} <> ${INVOICE_STATUS_CANCELLED}), 0.00)::text`,
      overdueCount: sql<number>`(count(*) filter (where ${invoices.status} = ${INVOICE_STATUS_FINAL} and ${invoices.due_date}::date < current_date and ${due} > 0))::int`,
    };
    const limit = filters?.limit ?? 100;
    const offset = filters?.offset ?? 0;

    if (searchTerm != null) {
      const [rows, [totals]] = await Promise.all([
        db
          .select({
            invoice: invoices,
            party: parties,
          })
          .from(invoices)
          .innerJoin(parties, eq(invoices.party_id, parties.id))
          .where(whereClause)
          .orderBy(desc(invoices.created_at), desc(invoices.id))
          .limit(limit)
          .offset(offset),
        db
          .select(totalsSelection)
          .from(invoices)
          .innerJoin(parties, eq(invoices.party_id, parties.id))
          .where(whereClause),
      ]);
      const invoicesWithParty = rows.map((r) => ({ ...r.invoice, party: r.party }));
      return { invoices: invoicesWithParty, ...totals };
    }

    const [rows, [totals]] = await Promise.all([
      db.query.invoices.findMany({
        where: whereClause,
        with: { party: true },
        orderBy: [desc(invoices.created_at), desc(invoices.id)],
        limit,
        offset,
      }),
      db.select(totalsSelection).from(invoices).where(whereClause),
    ]);

    return { invoices: rows, ...totals };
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

  /**
   * Generate the next invoice number scoped by (business, financial_year, invoice_type).
   * Each type has its own prefix/sequence from business settings; max suffix is taken across
   * all rows for that type in the FY (including soft-deleted), so numbers are not reused.
   */
  async getNextInvoiceNumber(
    businessId: number,
    financialYear: string,
    opts: { prefix: string; sequenceStart: number; invoiceType: string }
  ): Promise<string> {
    const result = await db
      .select({
        maxNumber: sql<number | null>`MAX(
          (regexp_match(${invoices.invoice_number}, '([0-9]+)$'))[1]::integer
        )`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.financial_year, financialYear),
          eq(invoices.invoice_type, opts.invoiceType)
        )
      );

    const prefix = normalizeDocumentPrefix(opts.prefix, "INV");
    const sequenceStart = Math.max(1, Number(opts.sequenceStart ?? 1) || 1);
    const maxNumber = result[0]?.maxNumber ?? null;
    return formatNextSequencedNumber(prefix, maxNumber, sequenceStart);
  }

  /**
   * Cancels a draft invoice: status CANCELLED, reason stored, PDF path cleared.
   * Does not set `is_deleted` — cancelled invoices stay visible in lists and remain in the FY for numbering.
   */
  async deleteInvoice(id: number, cancellationReason: string, tx?: DrizzleTx) {
    return this.update(
      id,
      {
        status: INVOICE_STATUS_CANCELLED,
        cancellation_reason: cancellationReason,
        storage_path: null,
        updated_at: new Date(),
      },
      tx
    );
  }
}

export const invoiceRepository = new InvoiceRepository();

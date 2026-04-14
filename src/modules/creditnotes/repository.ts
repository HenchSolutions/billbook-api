import { eq, and, desc, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { creditNoteAllocations, creditNotes } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { toMoneyString } from "../../utils/money.js";

export class CreditNoteRepository extends BaseRepository<typeof creditNotes> {
  constructor() {
    super(db, creditNotes, creditNotes.id);
  }

  protected defaultScope() {
    return eq(creditNotes.is_deleted, false);
  }

  async createCreditNote(
    data: {
      businessId: number;
      invoiceId: number;
      creditNoteNumber: string;
      amount: string;
      reason: string | null;
      createdBy: number;
    },
    tx?: DrizzleTx
  ) {
    return this.create(
      {
        business_id: data.businessId,
        invoice_id: data.invoiceId,
        credit_note_number: data.creditNoteNumber,
        amount: data.amount,
        reason: data.reason,
        status: "FINAL",
        affects_inventory: false,
        created_by: data.createdBy,
      },
      tx
    );
  }

  async getCreditNotesByBusiness(businessId: number, limit: number = 100, offset: number = 0) {
    return this.findMany({
      where: eq(creditNotes.business_id, businessId),
      limit,
      offset,
      orderBy: { column: creditNotes.created_at, direction: "desc" },
    });
  }

  async getCreditNotesByInvoice(invoiceId: number, businessId: number) {
    return this.findMany({
      where: [eq(creditNotes.invoice_id, invoiceId), eq(creditNotes.business_id, businessId)],
      orderBy: { column: creditNotes.created_at, direction: "desc" },
    });
  }

  async deleteCreditNote(id: number, tx?: DrizzleTx) {
    return this.update(
      id,
      { is_deleted: true, deleted_at: new Date(), updated_at: new Date() },
      tx
    );
  }

  async getNextCreditNoteNumber(businessId: number): Promise<string> {
    const result = await this.db
      .select({
        maxNumber: sql`CAST(SUBSTRING(${creditNotes.credit_note_number}, '[0-9]+$') AS INTEGER)`,
      })
      .from(creditNotes)
      .where(and(eq(creditNotes.business_id, businessId), eq(creditNotes.is_deleted, false)))
      .orderBy(desc(creditNotes.id))
      .limit(1);

    const lastNumber = (result[0]?.maxNumber as number) || 0;
    return `CN-${String(lastNumber + 1).padStart(6, "0")}`;
  }

  async getTotalCreditedAmount(invoiceId: number): Promise<string> {
    const result = await this.db
      .select({
        total: sql<string>`COALESCE(SUM(CAST(${creditNotes.amount} AS numeric)), 0)::text`,
      })
      .from(creditNotes)
      .where(
        and(
          eq(creditNotes.invoice_id, invoiceId),
          eq(creditNotes.is_deleted, false),
          eq(creditNotes.status, "FINAL")
        )
      );

    return toMoneyString(result[0]?.total ?? "0");
  }

  async getTotalAllocatedForCreditNote(creditNoteId: number, tx?: DrizzleTx): Promise<string> {
    const exec = tx ?? this.db;
    const result = await exec
      .select({
        total: sql<string>`COALESCE(SUM(CAST(${creditNoteAllocations.amount} AS numeric)), 0)::text`,
      })
      .from(creditNoteAllocations)
      .where(eq(creditNoteAllocations.credit_note_id, creditNoteId));

    return toMoneyString(result[0]?.total ?? "0");
  }
}

export const creditNoteRepository = new CreditNoteRepository();

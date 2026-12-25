import { and, asc, desc, eq, sql } from "drizzle-orm";
import {
  ApiError,
  ErrorCode,
  INVOICE_STATUS_FINAL,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
} from "../../constants/index.js";
import { db } from "../../db/client.js";
import {
  creditNoteAllocations,
  creditNotes,
  invoices,
  partyLedgerEntries,
} from "../../db/schema/index.js";
import type { CreditNoteAllocationInput } from "../../types/credit-note.types.js";
import { assertBusinessValidityForDocuments } from "../../utils/business-validity.js";
import {
  moneyAdd,
  moneyCompare,
  moneyIsPositive,
  moneySubtract,
  toMoneyString,
} from "../../utils/money.js";
import { auditService } from "../audit/service.js";
import { businessRepository } from "../business/repository.js";
import { invoiceRepository } from "../invoice/repository.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { creditNoteRepository } from "./repository.js";

function mergeAllocationsByInvoice(rows: CreditNoteAllocationInput[]): Map<number, string> {
  const m = new Map<number, string>();
  for (const r of rows) {
    const cur = m.get(r.invoiceId) ?? "0.00";
    m.set(r.invoiceId, moneyAdd(cur, toMoneyString(r.amount)));
  }
  return m;
}

export class CreditNoteService {
  private async getOwnedCreditNote(creditNoteId: number, businessId: number) {
    const cn = await creditNoteRepository.findOne([
      eq(creditNotes.id, creditNoteId),
      eq(creditNotes.business_id, businessId),
    ]);
    if (!cn) throw new ApiError(404, "Credit note not found", { code: ErrorCode.NOT_FOUND });
    return cn;
  }

  async getOwnedCreditNoteWithRelations(creditNoteId: number, businessId: number) {
    const row = await db.query.creditNotes.findFirst({
      where: and(
        eq(creditNotes.id, creditNoteId),
        eq(creditNotes.business_id, businessId),
        eq(creditNotes.is_deleted, false)
      ),
      with: {
        allocations: { with: { invoice: true } },
        invoice: { with: { party: true } },
      },
    });
    if (!row) throw new ApiError(404, "Credit note not found", { code: ErrorCode.NOT_FOUND });
    return row;
  }

  /**
   * Issue a credit note against a finalized sale invoice or sale return: posts party ledger immediately
   * (like a receipt). Allocate to finalized sale invoices via setCreditNoteAllocations.
   */
  async createCreditNote(
    businessId: number,
    userId: number,
    invoiceId: number,
    amount: string,
    reason?: string,
    actorRole?: string
  ) {
    const business = await businessRepository.findById(businessId);
    if (!business) {
      throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    }
    assertBusinessValidityForDocuments(business);

    const invoice = await invoiceRepository.findById(invoiceId);
    if (!invoice || invoice.business_id !== businessId || invoice.is_deleted) {
      throw new ApiError(404, "Invoice not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    if (invoice.status !== INVOICE_STATUS_FINAL) {
      throw new ApiError(400, "Credit notes can only be issued against finalized invoices", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    if (
      invoice.invoice_type !== INVOICE_TYPE_SALE_INVOICE &&
      invoice.invoice_type !== INVOICE_TYPE_SALE_RETURN
    ) {
      throw new ApiError(
        400,
        "Credit notes are only issued against sale invoices and sale returns",
        {
          code: ErrorCode.BAD_REQUEST,
        }
      );
    }

    if (!moneyIsPositive(amount)) {
      throw new ApiError(400, "Credit note amount must be positive", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const existingCredited = await creditNoteRepository.getTotalCreditedAmount(invoiceId);
    const invoiceTotal = toMoneyString(invoice.total_amount);
    const totalCredited = moneyAdd(existingCredited, amount);
    if (moneyCompare(totalCredited, invoiceTotal) > 0) {
      throw new ApiError(400, "Total credit notes cannot exceed the invoice total amount", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    if (invoice.invoice_type === INVOICE_TYPE_SALE_RETURN) {
      const paidAfterCn = moneyAdd(toMoneyString(invoice.paid_amount), amount);
      if (moneyCompare(paidAfterCn, invoiceTotal) > 0) {
        throw new ApiError(
          400,
          "Credit note would exceed refund already settled on this sale return (cash refunds + credit)",
          {
            code: ErrorCode.BAD_REQUEST,
            details: {
              maxRefundable: moneySubtract(invoiceTotal, toMoneyString(invoice.paid_amount)),
            },
          }
        );
      }
    }

    const creditNoteNumber = await creditNoteRepository.getNextCreditNoteNumber(businessId);

    const creditNote = await creditNoteRepository.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM invoices WHERE id = ${invoiceId} FOR UPDATE`);

      const [invLocked] = await tx
        .select()
        .from(invoices)
        .where(eq(invoices.id, invoiceId))
        .limit(1);
      const inv = invLocked ?? invoice;
      if (inv.party_id == null) {
        throw new ApiError(400, "Invoice is missing party for credit note", {
          code: ErrorCode.BAD_REQUEST,
        });
      }

      const created = await creditNoteRepository.createCreditNote(
        {
          businessId,
          invoiceId,
          creditNoteNumber,
          amount,
          reason: reason || null,
          createdBy: userId,
        },
        tx
      );

      // A finalized sale return already credited the party; its credit note only settles that credit.
      if (inv.invoice_type !== INVOICE_TYPE_SALE_RETURN) {
        await partyLedgerService.appendEntry(
          {
            businessId,
            partyId: inv.party_id,
            entryType: "CREDIT_NOTE",
            referenceType: "CREDIT_NOTE",
            referenceId: created.id,
            creditAmount: amount,
            createdAt: created.created_at ?? new Date(),
          },
          tx
        );
      }

      if (inv.invoice_type === INVOICE_TYPE_SALE_RETURN) {
        const total = toMoneyString(inv.total_amount);
        const paid = toMoneyString(inv.paid_amount);
        const newPaid = moneyAdd(paid, amount);
        if (moneyCompare(newPaid, total) > 0) {
          throw new ApiError(
            400,
            "This return was just settled by someone else. Refresh and check it.",
            {
              code: ErrorCode.BAD_REQUEST,
            }
          );
        }
        await tx
          .update(invoices)
          .set({
            paid_amount: newPaid,
            storage_path: null,
            updated_at: new Date(),
          })
          .where(eq(invoices.id, invoiceId));
      }

      return created;
    });

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "CREDIT_NOTE",
      creditNote.id,
      {
        invoiceId,
        amount,
        reason,
      },
      actorRole
    );

    return creditNote;
  }

  async getCreditNote(creditNoteId: number, businessId: number) {
    return this.getOwnedCreditNoteWithRelations(creditNoteId, businessId);
  }

  async listCreditNotes(businessId: number, limit: number = 50, offset: number = 0) {
    return db.query.creditNotes.findMany({
      where: and(eq(creditNotes.business_id, businessId), eq(creditNotes.is_deleted, false)),
      with: {
        allocations: true,
        invoice: { with: { party: true } },
      },
      orderBy: [desc(creditNotes.created_at), desc(creditNotes.id)],
      limit,
      offset,
    });
  }

  async listCreditNotesByInvoice(invoiceId: number, businessId: number) {
    return db.query.creditNotes.findMany({
      where: and(
        eq(creditNotes.invoice_id, invoiceId),
        eq(creditNotes.business_id, businessId),
        eq(creditNotes.is_deleted, false)
      ),
      with: {
        allocations: true,
        invoice: { with: { party: true } },
      },
      orderBy: [desc(creditNotes.created_at), desc(creditNotes.id)],
    });
  }

  /**
   * Replace allocations for a credit note. Unallocated balance = credit note amount − sum(allocations).
   * Updates sale invoice paid_amount only (party ledger was posted on create).
   */
  async setCreditNoteAllocations(
    creditNoteId: number,
    businessId: number,
    userId: number,
    allocationInputs: CreditNoteAllocationInput[],
    actorRole?: string
  ) {
    const cnRow = await this.getOwnedCreditNoteWithRelations(creditNoteId, businessId);
    if (cnRow.status !== "FINAL") {
      throw new ApiError(409, "Credit note is not active for allocation", {
        code: ErrorCode.CONFLICT,
      });
    }

    const merged = allocationInputs.length
      ? mergeAllocationsByInvoice(allocationInputs)
      : new Map<number, string>();

    let sumAlloc = "0.00";
    for (const amt of merged.values()) {
      sumAlloc = moneyAdd(sumAlloc, amt);
    }
    const cnTotal = toMoneyString(cnRow.amount);
    if (moneyCompare(sumAlloc, cnTotal) > 0) {
      throw new ApiError(400, "Allocated amounts exceed credit note total", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const sourcePartyId = cnRow.invoice?.party_id;
    if (sourcePartyId == null) {
      throw new ApiError(500, "Credit note source invoice missing party", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const oldAllocs = cnRow.allocations ?? [];
    const affectedInvoiceIds = new Set<number>();
    for (const a of oldAllocs) affectedInvoiceIds.add(a.invoice_id);
    for (const id of merged.keys()) affectedInvoiceIds.add(id);

    await db.transaction(async (tx) => {
      await tx
        .select({ id: creditNotes.id })
        .from(creditNotes)
        .where(and(eq(creditNotes.id, creditNoteId), eq(creditNotes.business_id, businessId)));

      const ids = [...affectedInvoiceIds];
      for (const iid of ids) {
        await tx.execute(sql`SELECT id FROM invoices WHERE id = ${iid} FOR UPDATE`);
      }

      for (const old of oldAllocs) {
        const [inv] = await tx.select().from(invoices).where(eq(invoices.id, old.invoice_id));
        if (!inv) continue;
        const newPaid = moneySubtract(toMoneyString(inv.paid_amount), toMoneyString(old.amount));
        await tx
          .update(invoices)
          .set({
            paid_amount: newPaid,
            storage_path: null,
            updated_at: new Date(),
          })
          .where(eq(invoices.id, old.invoice_id));
      }

      await tx
        .delete(creditNoteAllocations)
        .where(eq(creditNoteAllocations.credit_note_id, creditNoteId));

      for (const [invoiceId, amount] of merged) {
        if (moneyCompare(amount, "0.00") <= 0) continue;
        const invRows = await tx
          .select()
          .from(invoices)
          .where(
            and(
              eq(invoices.id, invoiceId),
              eq(invoices.business_id, businessId),
              eq(invoices.is_deleted, false)
            )
          );
        const inv = invRows[0];
        if (!inv) {
          throw new ApiError(404, `Invoice ${invoiceId} not found`, { code: ErrorCode.NOT_FOUND });
        }
        if (inv.party_id !== sourcePartyId) {
          throw new ApiError(400, "Invoice does not belong to the same party as the credit note", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        if (inv.status !== INVOICE_STATUS_FINAL) {
          throw new ApiError(409, "Only finalized invoices can receive credit note allocations", {
            code: ErrorCode.CONFLICT,
          });
        }
        if (inv.invoice_type !== INVOICE_TYPE_SALE_INVOICE) {
          throw new ApiError(400, "Credit note allocations apply only to sale invoices", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        const due = moneySubtract(toMoneyString(inv.total_amount), toMoneyString(inv.paid_amount));
        if (moneyCompare(amount, due) > 0) {
          throw new ApiError(400, `Allocation for invoice ${invoiceId} exceeds balance due`, {
            code: ErrorCode.BAD_REQUEST,
            details: { invoiceId, maxAmount: due },
          });
        }
        await tx.insert(creditNoteAllocations).values({
          credit_note_id: creditNoteId,
          invoice_id: invoiceId,
          amount,
        });
        await tx
          .update(invoices)
          .set({
            paid_amount: moneyAdd(toMoneyString(inv.paid_amount), amount),
            storage_path: null,
            updated_at: new Date(),
          })
          .where(eq(invoices.id, invoiceId));
      }
    });

    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "CREDIT_NOTE",
      creditNoteId,
      { allocations: Object.fromEntries(merged) },
      actorRole
    );

    return this.getOwnedCreditNoteWithRelations(creditNoteId, businessId);
  }

  async listPartyOpenSaleInvoices(businessId: number, partyId: number) {
    const rows = await db
      .select({
        id: invoices.id,
        invoice_number: invoices.invoice_number,
        invoice_date: invoices.invoice_date,
        total_amount: invoices.total_amount,
        paid_amount: invoices.paid_amount,
        status: invoices.status,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.party_id, partyId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.invoice_type, INVOICE_TYPE_SALE_INVOICE),
          eq(invoices.is_deleted, false)
        )
      )
      .orderBy(asc(invoices.invoice_date), asc(invoices.id));

    return rows.map((r) => {
      const total = toMoneyString(r.total_amount);
      const paid = toMoneyString(r.paid_amount);
      const due = moneySubtract(total, paid);
      return {
        id: r.id,
        invoiceNumber: r.invoice_number,
        invoiceDate: r.invoice_date,
        totalAmount: total,
        paidAmount: paid,
        dueAmount: due,
        status: r.status,
        invoiceType: "SALE_INVOICE",
      };
    });
  }

  /**
   * Delete a credit note only when nothing is allocated. Reverses the party ledger credit from create, if any.
   */
  async deleteCreditNote(
    creditNoteId: number,
    businessId: number,
    userId: number,
    actorRole?: string
  ) {
    const cn = await this.getOwnedCreditNote(creditNoteId, businessId);

    const allocated = await creditNoteRepository.getTotalAllocatedForCreditNote(creditNoteId);
    if (moneyCompare(allocated, "0.00") > 0) {
      throw new ApiError(
        409,
        "Cannot delete a credit note that has allocations; clear allocations first",
        {
          code: ErrorCode.CONFLICT,
        }
      );
    }

    const invoice = await invoiceRepository.findById(cn.invoice_id);
    if (!invoice || invoice.business_id !== businessId) {
      throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    }

    await creditNoteRepository.transaction(async (tx) => {
      await tx.execute(sql`SELECT id FROM invoices WHERE id = ${cn.invoice_id} FOR UPDATE`);

      // Only undo a credit that was posted: credit notes for sale returns no longer post one.
      const [posted] = await tx
        .select({ id: partyLedgerEntries.id })
        .from(partyLedgerEntries)
        .where(
          and(
            eq(partyLedgerEntries.business_id, businessId),
            eq(partyLedgerEntries.reference_type, "CREDIT_NOTE"),
            eq(partyLedgerEntries.reference_id, creditNoteId)
          )
        )
        .limit(1);
      if (posted) {
        await partyLedgerService.appendEntry(
          {
            businessId,
            partyId: invoice.party_id,
            entryType: "CREDIT_NOTE",
            referenceType: "CREDIT_NOTE_VOID",
            referenceId: creditNoteId,
            debitAmount: toMoneyString(cn.amount),
            createdAt: new Date(),
          },
          tx
        );
      }

      if (invoice.invoice_type === INVOICE_TYPE_SALE_RETURN) {
        const [invNow] = await tx
          .select()
          .from(invoices)
          .where(eq(invoices.id, cn.invoice_id))
          .limit(1);
        if (invNow) {
          const paid = toMoneyString(invNow.paid_amount);
          const reduced = moneySubtract(paid, toMoneyString(cn.amount));
          const newPaid = moneyCompare(reduced, "0.00") < 0 ? "0.00" : toMoneyString(reduced);
          await tx
            .update(invoices)
            .set({
              paid_amount: newPaid,
              storage_path: null,
              updated_at: new Date(),
            })
            .where(eq(invoices.id, cn.invoice_id));
        }
      }

      const deleted = await creditNoteRepository.deleteCreditNote(creditNoteId, tx);
      if (!deleted) throw new ApiError(404, "Credit note not found", { code: ErrorCode.NOT_FOUND });
    });

    await auditService.logAction(
      businessId,
      userId,
      "DELETE",
      "CREDIT_NOTE",
      creditNoteId,
      undefined,
      actorRole
    );

    return cn;
  }

  /**
   * Credit note amounts applied to a sale invoice (for invoice detail payment lines).
   */
  async listAllocationsForInvoice(invoiceId: number, businessId: number) {
    const rows = await db
      .select({
        allocation: creditNoteAllocations,
        creditNote: creditNotes,
      })
      .from(creditNoteAllocations)
      .innerJoin(creditNotes, eq(creditNoteAllocations.credit_note_id, creditNotes.id))
      .where(
        and(
          eq(creditNoteAllocations.invoice_id, invoiceId),
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.is_deleted, false)
        )
      )
      .orderBy(asc(creditNoteAllocations.created_at));

    return rows;
  }
}

export const creditNoteService = new CreditNoteService();

import { and, eq, inArray, sql } from "drizzle-orm";
import { ApiError, ErrorCode, INVOICE_TYPE_SALE_INVOICE } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { creditNotes, invoiceItems, items, stockLedger } from "../../db/schema/index.js";
import { assertBusinessValidityForDocuments } from "../../utils/business-validity.js";
import {
  moneyAdd,
  moneyCompare,
  moneyIsPositive,
  moneyProportionalQuantity,
  toMoneyString,
} from "../../utils/money.js";
import { auditService } from "../audit/service.js";
import { businessRepository } from "../business/repository.js";
import { invoiceRepository } from "../invoice/repository.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { creditNoteRepository } from "./repository.js";

export class CreditNoteService {
  private async getOwnedCreditNote(creditNoteId: number, businessId: number) {
    const cn = await creditNoteRepository.findOne([
      eq(creditNotes.id, creditNoteId),
      eq(creditNotes.business_id, businessId),
    ]);
    if (!cn) throw new ApiError(404, "Credit note not found", { code: ErrorCode.NOT_FOUND });
    return cn;
  }

  async createCreditNote(
    businessId: number,
    userId: number,
    invoiceId: number,
    amount: string,
    reason?: string,
    affectsInventory: boolean = false,
    actorRole?: string
  ) {
    const business = await businessRepository.findById(businessId);
    if (!business) {
      throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    }
    assertBusinessValidityForDocuments(business);

    // Verify the invoice exists and belongs to this business
    const invoice = await invoiceRepository.findById(invoiceId);
    if (!invoice || invoice.business_id !== businessId || invoice.is_deleted) {
      throw new ApiError(404, "Invoice not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    // Only allow credit notes on FINAL invoices
    if (invoice.status !== "FINAL") {
      throw new ApiError(400, "Credit notes can only be issued against finalized invoices", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    // Check total credited amount won't exceed invoice total
    // WHY: Decimal-safe comparison prevents float rounding from allowing over-credits
    const existingCredited = await creditNoteRepository.getTotalCreditedAmount(invoiceId);
    const invoiceTotal = toMoneyString(invoice.total_amount);

    if (!moneyIsPositive(amount)) {
      throw new ApiError(400, "Credit note amount must be positive", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const totalCredited = moneyAdd(existingCredited, amount);
    if (moneyCompare(totalCredited, invoiceTotal) > 0) {
      throw new ApiError(400, "Total credit notes cannot exceed the invoice total amount", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    if (affectsInventory) {
      if (invoice.invoice_type !== INVOICE_TYPE_SALE_INVOICE) {
        throw new ApiError(
          400,
          "Inventory-affecting credit notes are only allowed on sale invoices",
          { code: ErrorCode.BAD_REQUEST }
        );
      }
      const invLines = await db
        .select()
        .from(invoiceItems)
        .where(eq(invoiceItems.invoice_id, invoiceId));
      const catalogIds = [
        ...new Set(invLines.map((r) => r.item_id).filter((id): id is number => id != null)),
      ];
      const catalogRows =
        catalogIds.length > 0
          ? await db
              .select({ id: items.id, type: items.type })
              .from(items)
              .where(and(eq(items.business_id, businessId), inArray(items.id, catalogIds)))
          : [];
      const typeByItemId = new Map(catalogRows.map((r) => [r.id, r.type]));
      const hasStockLine = invLines.some(
        (r) =>
          r.item_id != null && typeByItemId.get(r.item_id) === "STOCK" && r.stock_entry_id != null
      );
      if (!hasStockLine) {
        throw new ApiError(
          400,
          "This invoice has no stock lines with batches; disable affectsInventory or use a sale invoice with inventory.",
          { code: ErrorCode.BAD_REQUEST }
        );
      }
    }

    const creditNoteNumber = await creditNoteRepository.getNextCreditNoteNumber(businessId);

    const creditNote = await creditNoteRepository.createCreditNote({
      businessId,
      invoiceId,
      creditNoteNumber,
      amount,
      reason: reason || null,
      createdBy: userId,
      affectsInventory,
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
    return this.getOwnedCreditNote(creditNoteId, businessId);
  }

  async listCreditNotes(businessId: number, limit: number = 50, offset: number = 0) {
    return creditNoteRepository.getCreditNotesByBusiness(businessId, limit, offset);
  }

  async listCreditNotesByInvoice(invoiceId: number, businessId: number) {
    return creditNoteRepository.getCreditNotesByInvoice(invoiceId, businessId);
  }

  async finalizeCreditNote(
    creditNoteId: number,
    businessId: number,
    userId: number,
    actorRole?: string
  ) {
    const cn = await this.getOwnedCreditNote(creditNoteId, businessId);

    if (cn.status === "FINAL") {
      throw new ApiError(400, "Credit note is already finalized", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const finalized = await creditNoteRepository.transaction(async (tx) => {
      // Lock the invoice row to serialize concurrent credit note finalizations
      await tx.execute(sql`SELECT id FROM invoices WHERE id = ${cn.invoice_id} FOR UPDATE`);

      const invoice = await invoiceRepository.findById(cn.invoice_id);
      if (!invoice) {
        throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
      }
      if (invoice.business_id !== businessId || invoice.is_deleted) {
        throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
      }

      const existingCredited = await creditNoteRepository.getTotalCreditedAmount(cn.invoice_id);
      const totalCredited = moneyAdd(existingCredited, cn.amount);
      const invoiceTotal = toMoneyString(invoice.total_amount);

      if (moneyCompare(totalCredited, invoiceTotal) > 0) {
        throw new ApiError(400, "Total credit notes would exceed the invoice total amount", {
          code: ErrorCode.BAD_REQUEST,
        });
      }

      const updated = await creditNoteRepository.finalizeCreditNote(creditNoteId, tx);

      await partyLedgerService.appendEntry(
        {
          businessId,
          partyId: invoice.party_id,
          entryType: "CREDIT_NOTE",
          referenceType: "CREDIT_NOTE",
          referenceId: creditNoteId,
          creditAmount: cn.amount,
          createdAt: new Date(),
        },
        tx
      );

      if (cn.affects_inventory) {
        if (invoice.invoice_type !== INVOICE_TYPE_SALE_INVOICE) {
          throw new ApiError(
            409,
            "Inventory credit notes can only be finalized against sale invoices",
            { code: ErrorCode.CONFLICT }
          );
        }
        const invTotal = toMoneyString(invoice.total_amount);
        if (!moneyIsPositive(invTotal)) {
          throw new ApiError(400, "Invalid invoice total for inventory credit", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        const invLineRows = await tx
          .select()
          .from(invoiceItems)
          .where(eq(invoiceItems.invoice_id, cn.invoice_id));
        const catalogIds = [
          ...new Set(invLineRows.map((r) => r.item_id).filter((id): id is number => id != null)),
        ];
        const catalogRows =
          catalogIds.length > 0
            ? await tx
                .select({ id: items.id, type: items.type })
                .from(items)
                .where(and(eq(items.business_id, businessId), inArray(items.id, catalogIds)))
            : [];
        const typeByItemId = new Map(catalogRows.map((r) => [r.id, r.type]));
        let sawStockLine = false;
        for (const row of invLineRows) {
          if (row.item_id == null) continue;
          if (typeByItemId.get(row.item_id) !== "STOCK") continue;
          sawStockLine = true;
          if (row.stock_entry_id == null) {
            throw new ApiError(
              400,
              "Sale invoice is missing stock batch on a stock line; cannot apply inventory credit.",
              {
                code: ErrorCode.BAD_REQUEST,
                details: { invoiceItemId: row.id, itemId: row.item_id },
              }
            );
          }
          const qtyRestore = moneyProportionalQuantity(
            toMoneyString(cn.amount),
            toMoneyString(row.quantity),
            invTotal
          );
          if (!moneyIsPositive(qtyRestore)) continue;
          await tx.insert(stockLedger).values({
            business_id: businessId,
            item_id: row.item_id,
            movement_type: "RETURN",
            quantity: qtyRestore,
            reference_id: row.stock_entry_id,
            reference_type: "STOCK_ENTRY",
            created_by: userId,
            notes: `Credit note ${cn.credit_note_number}`,
          });
        }
        if (!sawStockLine) {
          throw new ApiError(
            409,
            "Credit note is marked as affecting inventory but the invoice has no stock lines.",
            { code: ErrorCode.CONFLICT }
          );
        }
      }

      return updated;
    });

    await auditService.logAction(
      businessId,
      userId,
      "FINALIZE",
      "CREDIT_NOTE",
      creditNoteId,
      undefined,
      actorRole
    );

    return finalized;
  }

  async deleteCreditNote(
    creditNoteId: number,
    businessId: number,
    userId: number,
    actorRole?: string
  ) {
    const cn = await this.getOwnedCreditNote(creditNoteId, businessId);

    if (cn.status === "FINAL") {
      throw new ApiError(400, "Cannot delete a finalized credit note", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const deleted = await creditNoteRepository.deleteCreditNote(creditNoteId);
    if (!deleted) throw new ApiError(404, "Credit note not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(
      businessId,
      userId,
      "DELETE",
      "CREDIT_NOTE",
      creditNoteId,
      undefined,
      actorRole
    );

    return deleted;
  }
}

export const creditNoteService = new CreditNoteService();

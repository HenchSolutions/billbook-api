import { eq, sql } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { creditNotes } from "../../db/schema/index.js";
import { assertBusinessValidityForDocuments } from "../../utils/business-validity.js";
import { moneyAdd, moneyCompare, moneyIsPositive, toMoneyString } from "../../utils/money.js";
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

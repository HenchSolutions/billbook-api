import { eq } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants";
import { creditNotes } from "../../db/schema";
import { auditService } from "../audit/service";
import { invoiceRepository } from "../invoice/repository";
import { creditNoteRepository } from "./repository";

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
    reason?: string
  ) {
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
    const existingCredited = await creditNoteRepository.getTotalCreditedAmount(invoiceId);
    const newAmount = parseFloat(amount);
    const invoiceTotal = parseFloat(invoice.total_amount);

    if (newAmount <= 0) {
      throw new ApiError(400, "Credit note amount must be positive", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    if (existingCredited + newAmount > invoiceTotal) {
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
    });

    await auditService.logAction(businessId, userId, "CREATE", "CREDIT_NOTE", creditNote.id, {
      invoiceId,
      amount,
      reason,
    });

    return creditNote;
  }

  async getCreditNote(creditNoteId: number, businessId: number) {
    return this.getOwnedCreditNote(creditNoteId, businessId);
  }

  async listCreditNotes(businessId: number) {
    return creditNoteRepository.findMany({ where: eq(creditNotes.business_id, businessId) });
  }

  async listCreditNotesByInvoice(invoiceId: number, businessId: number) {
    return creditNoteRepository.getCreditNotesByInvoice(invoiceId, businessId);
  }

  async finalizeCreditNote(creditNoteId: number, businessId: number, userId: number) {
    const cn = await this.getOwnedCreditNote(creditNoteId, businessId);

    if (cn.status === "FINAL") {
      throw new ApiError(400, "Credit note is already finalized", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    // Re-validate amount against invoice total before finalizing
    const existingCredited = await creditNoteRepository.getTotalCreditedAmount(cn.invoice_id);
    const invoice = await invoiceRepository.findById(cn.invoice_id);
    if (!invoice) {
      throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    }
    const cnAmount = parseFloat(cn.amount);
    const invoiceTotal = parseFloat(invoice.total_amount);

    if (existingCredited + cnAmount > invoiceTotal) {
      throw new ApiError(400, "Total credit notes would exceed the invoice total amount", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const finalized = await creditNoteRepository.finalizeCreditNote(creditNoteId);

    await auditService.logAction(businessId, userId, "FINALIZE", "CREDIT_NOTE", creditNoteId);

    return finalized;
  }

  async deleteCreditNote(creditNoteId: number, businessId: number, userId: number) {
    const cn = await this.getOwnedCreditNote(creditNoteId, businessId);

    if (cn.status === "FINAL") {
      throw new ApiError(400, "Cannot delete a finalized credit note", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const deleted = await creditNoteRepository.deleteCreditNote(creditNoteId);
    if (!deleted) throw new ApiError(404, "Credit note not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(businessId, userId, "DELETE", "CREDIT_NOTE", creditNoteId);

    return deleted;
  }
}

export const creditNoteService = new CreditNoteService();

import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { INVOICE_STATUS_FINAL, type OutboundPaymentCategory } from "../../constants/index.js";
import {
  INVOICE_STATUS_CANCELLED,
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
} from "../../constants/invoice.js";
import { db } from "../../db/client.js";
import { businessSettings, invoices, parties, payments } from "../../db/schema/index.js";
import { assertBusinessValidityForDocuments } from "../../utils/business-validity.js";
import { computeFinancialYear } from "../../utils/financial-year.js";
import { buildFormattedAddress } from "../../utils/format-address.js";
import { moneyAdd, moneyCompare, moneySubtract, toMoneyString } from "../../utils/money.js";
import { renderPaymentVoucherPdf } from "../../utils/payment-voucher-pdf.js";
import type { PaymentVoucherPdfData } from "../../utils/payment-voucher-pdf.js";
import { getClientIpFromContext } from "../../utils/request-context.js";
import { getSignedUrl, uploadFile } from "../../utils/storage.js";
import { auditService } from "../audit/service.js";
import { businessRepository } from "../business/repository.js";
import { recordBusinessTransactionForExpensePayment } from "../business-transactions/recorder.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { partyRepository } from "../parties/repository.js";
import { getNextOutboundPaymentNumber } from "./repository.js";

export class OutboundPaymentService {
  async createOutbound(
    businessId: number,
    userId: number,
    input: {
      category: OutboundPaymentCategory;
      amount: string;
      paymentMethod: string;
      referenceNumber?: string;
      notes?: string;
      partyId?: number;
      invoiceId?: number;
      payeeName?: string;
      expenseCategory?: string;
      paidAt?: Date;
    },
    actorRole?: string
  ) {
    const paidAt = input.paidAt ?? new Date();
    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });

    assertBusinessValidityForDocuments(business);

    const settingsRows = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.business_id, businessId))
      .limit(1);
    const settings = settingsRows[0] ?? null;
    const fyStart = settings?.financial_year_start_month ?? business.financial_year_start;
    const financialYear = computeFinancialYear(paidAt, fyStart);
    const prefix = (settings?.payment_prefix ?? "PAY").trim() || "PAY";
    const seqStart = settings?.payment_sequence_start ?? 1;
    const paymentNumber = await getNextOutboundPaymentNumber(businessId, financialYear, {
      prefix,
      sequenceStart: seqStart,
    });

    let partyId: number | null = null;
    let invoiceId: number | null = null;
    /** Cumulative refunds after this payment — used to sync `invoices.paid_amount` (dashboard / status). */
    let saleReturnInvoicePaidAmountAfter: string | undefined;
    /** Purchase bill balance after this supplier payment (partial payments supported). */
    let purchaseInvoicePaidAmountAfter: string | undefined;
    /** `paid_amount` the checks below were made against; compared again once the row is locked. */
    let checkedPaidAmount: string | undefined;
    const createdIp = getClientIpFromContext() ?? undefined;

    if (input.category === "SALE_RETURN_REFUND") {
      const invId = input.invoiceId;
      const pid = input.partyId;
      if (invId == null || pid == null) {
        throw new ApiError(400, "partyId and invoiceId required for sale return refund", {
          code: ErrorCode.BAD_REQUEST,
        });
      }
      const invRows = await db
        .select()
        .from(invoices)
        .where(
          and(
            eq(invoices.id, invId),
            eq(invoices.business_id, businessId),
            eq(invoices.is_deleted, false)
          )
        );
      const inv = invRows[0];
      if (!inv) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
      if (inv.invoice_type !== INVOICE_TYPE_SALE_RETURN) {
        throw new ApiError(400, "Only sale return documents accept refund payments here", {
          code: ErrorCode.BAD_REQUEST,
        });
      }
      if (inv.status !== INVOICE_STATUS_FINAL) {
        throw new ApiError(409, "Invoice must be finalized before recording refund", {
          code: ErrorCode.CONFLICT,
        });
      }
      if (inv.party_id !== pid) {
        throw new ApiError(400, "Party does not match invoice", { code: ErrorCode.BAD_REQUEST });
      }
      const total = toMoneyString(inv.total_amount);
      const alreadySettled = toMoneyString(inv.paid_amount);
      const after = moneyAdd(alreadySettled, input.amount);
      if (moneyCompare(after, total) > 0) {
        throw new ApiError(400, "Refund total would exceed sale return amount", {
          code: ErrorCode.BAD_REQUEST,
          details: { maxRefundable: moneySubtract(total, alreadySettled) },
        });
      }
      saleReturnInvoicePaidAmountAfter = after;
      checkedPaidAmount = alreadySettled;
      partyId = pid;
      invoiceId = invId;
    } else if (input.category === "PARTY_PAYMENT") {
      const pid = input.partyId;
      if (pid == null) {
        throw new ApiError(400, "partyId required for party payment", {
          code: ErrorCode.BAD_REQUEST,
        });
      }
      const party = await partyRepository.findById(pid);
      if (!party || party.business_id !== businessId) {
        throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
      }
      partyId = pid;

      const invId = input.invoiceId;
      if (invId != null) {
        const invRows = await db
          .select()
          .from(invoices)
          .where(
            and(
              eq(invoices.id, invId),
              eq(invoices.business_id, businessId),
              eq(invoices.is_deleted, false)
            )
          );
        const inv = invRows[0];
        if (!inv) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
        if (inv.invoice_type !== INVOICE_TYPE_PURCHASE_INVOICE) {
          throw new ApiError(
            400,
            "invoiceId on party payment is only for PURCHASE_INVOICE (supplier bill settlement)",
            { code: ErrorCode.BAD_REQUEST }
          );
        }
        if (inv.status === INVOICE_STATUS_CANCELLED) {
          throw new ApiError(409, "Cannot record payment on cancelled invoice", {
            code: ErrorCode.CONFLICT,
          });
        }
        if (inv.status !== INVOICE_STATUS_FINAL) {
          throw new ApiError(409, "Invoice must be finalized before recording supplier payment", {
            code: ErrorCode.CONFLICT,
          });
        }
        if (inv.party_id !== pid) {
          throw new ApiError(400, "Party does not match invoice", { code: ErrorCode.BAD_REQUEST });
        }
        const due = moneySubtract(toMoneyString(inv.total_amount), toMoneyString(inv.paid_amount));
        if (moneyCompare(due, "0.00") <= 0) {
          throw new ApiError(400, "Invoice is already fully paid", { code: ErrorCode.BAD_REQUEST });
        }
        if (moneyCompare(input.amount, due) > 0) {
          throw new ApiError(400, "Payment exceeds balance due on purchase invoice", {
            code: ErrorCode.BAD_REQUEST,
            details: { maxPayable: due },
          });
        }
        invoiceId = invId;
        checkedPaidAmount = toMoneyString(inv.paid_amount);
        purchaseInvoicePaidAmountAfter = moneyAdd(checkedPaidAmount, input.amount);
      }
    } else {
      partyId = null;
    }

    const row = await db.transaction(async (tx) => {
      if (invoiceId != null && checkedPaidAmount != null) {
        const [locked] = await tx
          .select({ paid: invoices.paid_amount })
          .from(invoices)
          .where(eq(invoices.id, invoiceId))
          .for("update");
        if (moneyCompare(toMoneyString(locked.paid), checkedPaidAmount) !== 0) {
          throw new ApiError(409, "This was just settled by someone else. Refresh and check it.", {
            code: ErrorCode.CONFLICT,
          });
        }
      }

      const [p] = await tx
        .insert(payments)
        .values({
          business_id: businessId,
          party_id: partyId,
          invoice_id: invoiceId,
          amount: input.amount,
          payment_method: input.paymentMethod,
          reference_number: input.referenceNumber,
          notes: input.notes,
          payment_category: input.category,
          payment_number: paymentNumber,
          financial_year: financialYear,
          payee_name: (() => {
            if (input.category === "EXPENSE") {
              const n = input.payeeName?.trim();
              if (!n) {
                throw new ApiError(400, "payeeName required for expense", {
                  code: ErrorCode.BAD_REQUEST,
                });
              }
              return n;
            }
            return input.payeeName?.trim() ?? null;
          })(),
          expense_category: input.expenseCategory ?? null,
          created_by: userId,
          created_ip: createdIp,
          paid_at: paidAt,
        })
        .returning();

      if (partyId != null) {
        await partyLedgerService.appendEntry(
          {
            businessId,
            partyId,
            entryType: "PAYMENT",
            referenceType: "OUTBOUND_PAYMENT",
            referenceId: p.id,
            debitAmount: input.amount,
            createdAt: p.created_at,
          },
          tx
        );
      } else if (input.category === "EXPENSE") {
        const payeeForRegister = p.payee_name?.trim();
        if (!payeeForRegister) {
          throw new ApiError(500, "Expense payee not persisted");
        }
        await recordBusinessTransactionForExpensePayment(tx, {
          businessId,
          paymentId: p.id,
          amount: input.amount,
          paymentMethod: input.paymentMethod,
          referenceNumber: input.referenceNumber,
          notes: input.notes,
          payeeName: payeeForRegister,
          expenseCategory: input.expenseCategory,
          createdAt: p.created_at,
        });
      }

      if (saleReturnInvoicePaidAmountAfter != null && invoiceId != null) {
        await tx
          .update(invoices)
          .set({
            paid_amount: saleReturnInvoicePaidAmountAfter,
            storage_path: null,
            updated_at: new Date(),
          })
          .where(eq(invoices.id, invoiceId));
      } else if (purchaseInvoicePaidAmountAfter != null && invoiceId != null) {
        await tx
          .update(invoices)
          .set({
            paid_amount: purchaseInvoicePaidAmountAfter,
            storage_path: null,
            updated_at: new Date(),
          })
          .where(eq(invoices.id, invoiceId));
      }

      return p;
    });

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "OUTBOUND_PAYMENT",
      row.id,
      {
        category: input.category,
        amount: input.amount,
        paymentNumber,
        partyId,
        invoiceId,
      },
      actorRole
    );

    return row;
  }

  /**
   * Cancel a payment entered by mistake: the linked bill or return is owed again and the party
   * ledger gets an opposite entry. The voucher keeps its number and stays in the list.
   */
  async cancelOutbound(paymentId: number, businessId: number, userId: number, actorRole?: string) {
    await this.getOwnedOutbound(paymentId, businessId);

    const row = await db.transaction(async (tx) => {
      const [p] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
      if (p.cancelled_at) {
        throw new ApiError(409, "This payment was already cancelled", { code: ErrorCode.CONFLICT });
      }

      if (p.invoice_id != null) {
        const [inv] = await tx
          .select({ paid: invoices.paid_amount })
          .from(invoices)
          .where(eq(invoices.id, p.invoice_id))
          .for("update");
        await tx
          .update(invoices)
          .set({
            paid_amount: moneySubtract(toMoneyString(inv.paid), toMoneyString(p.amount)),
            storage_path: null,
            updated_at: new Date(),
          })
          .where(eq(invoices.id, p.invoice_id));
      }

      if (p.party_id != null) {
        await partyLedgerService.appendEntry(
          {
            businessId,
            partyId: p.party_id,
            entryType: "PAYMENT",
            referenceType: "OUTBOUND_PAYMENT_VOID",
            referenceId: p.id,
            creditAmount: p.amount,
          },
          tx
        );
      } else {
        await recordBusinessTransactionForExpensePayment(tx, {
          businessId,
          paymentId: p.id,
          amount: p.amount,
          paymentMethod: p.payment_method,
          referenceNumber: p.reference_number,
          notes: p.notes,
          payeeName: p.payee_name ?? "",
          expenseCategory: p.expense_category,
          createdAt: new Date(),
          cancelled: true,
        });
      }

      const [updated] = await tx
        .update(payments)
        .set({ cancelled_at: new Date(), storage_path: null })
        .where(eq(payments.id, paymentId))
        .returning();
      return updated;
    });

    await auditService.logAction(
      businessId,
      userId,
      "CANCEL",
      "OUTBOUND_PAYMENT",
      paymentId,
      {
        category: row.payment_category,
        amount: row.amount,
        paymentNumber: row.payment_number,
        partyId: row.party_id,
        invoiceId: row.invoice_id,
      },
      actorRole
    );

    return row;
  }

  async listOutbound(
    businessId: number,
    opts: {
      category?: OutboundPaymentCategory;
      partyId?: number;
      limit: number;
      offset: number;
    }
  ) {
    const conds = [eq(payments.business_id, businessId), isNotNull(payments.payment_category)];
    if (opts.category) conds.push(eq(payments.payment_category, opts.category));
    if (opts.partyId != null) conds.push(eq(payments.party_id, opts.partyId));

    const whereClause = and(...conds);
    const rows = await db
      .select()
      .from(payments)
      .where(whereClause)
      .orderBy(desc(payments.paid_at), desc(payments.id))
      .limit(opts.limit)
      .offset(opts.offset);

    const [countRow] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(payments)
      .where(whereClause);

    return {
      payments: rows.map((p) => ({
        id: p.id,
        category: p.payment_category,
        paymentNumber: p.payment_number,
        financialYear: p.financial_year,
        partyId: p.party_id,
        invoiceId: p.invoice_id,
        amount: toMoneyString(p.amount),
        paymentMethod: p.payment_method,
        referenceNumber: p.reference_number,
        notes: p.notes,
        payeeName: p.payee_name,
        expenseCategory: p.expense_category,
        paidAt: p.paid_at,
        createdAt: p.created_at,
        cancelledAt: p.cancelled_at,
      })),
      total: countRow?.n ?? 0,
    };
  }

  async getOwnedOutbound(paymentId: number, businessId: number) {
    const [p] = await db
      .select()
      .from(payments)
      .where(
        and(
          eq(payments.id, paymentId),
          eq(payments.business_id, businessId),
          isNotNull(payments.payment_category)
        )
      );
    if (!p) throw new ApiError(404, "Payment not found", { code: ErrorCode.NOT_FOUND });
    return p;
  }

  async getOutboundPdfMetadata(paymentId: number, businessId: number) {
    const p = await this.getOwnedOutbound(paymentId, businessId);
    if (p.cancelled_at) {
      throw new ApiError(409, "This payment was cancelled", { code: ErrorCode.CONFLICT });
    }
    const category = p.payment_category as OutboundPaymentCategory;
    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });

    const storagePath = `payments-outbound/${businessId}/${p.payment_number}.pdf`;
    if (p.storage_path === storagePath) {
      try {
        const url = await getSignedUrl(p.storage_path);
        if (url) {
          return {
            downloadUrl: url,
            generatedAt: new Date().toISOString(),
            storageConfigured: true as const,
          };
        }
      } catch {
        /* regenerate */
      }
    }

    let paidToName = p.payee_name ?? "—";
    let paidToDetail: string | null = null;
    let linkedInv: string | null = null;

    if (p.party_id) {
      const [party] = await db.select().from(parties).where(eq(parties.id, p.party_id));
      if (party) {
        paidToName = party.name;
        paidToDetail = buildFormattedAddress({
          street: party.address,
          city: party.city,
          state: party.state,
          pincode: party.postal_code,
        });
        if (party.phone)
          paidToDetail = [paidToDetail, `Phone: ${party.phone}`].filter(Boolean).join(" · ");
      }
    }

    if (p.invoice_id) {
      const [inv] = await db
        .select({ invoice_number: invoices.invoice_number })
        .from(invoices)
        .where(eq(invoices.id, p.invoice_id));
      linkedInv = inv?.invoice_number ?? null;
    }

    const pdfData: PaymentVoucherPdfData = {
      paymentNumber: p.payment_number ?? "",
      paidAt: p.paid_at,
      category,
      businessName: business.name,
      businessGstin: business.gstin,
      businessAddressLine: buildFormattedAddress({
        street: business.street,
        area: business.area,
        city: business.city,
        state: business.state,
        pincode: business.pincode,
        country: business.country,
      }),
      businessPhone: business.phone,
      paidToName,
      paidToDetail,
      amount: toMoneyString(p.amount),
      paymentMethod: p.payment_method,
      referenceNumber: p.reference_number,
      notes: p.notes,
      linkedInvoiceNumber: linkedInv,
      expenseCategory: p.expense_category,
    };

    const pdfBytes = await renderPaymentVoucherPdf(pdfData);
    const stored = await uploadFile(storagePath, Buffer.from(pdfBytes), "application/pdf");
    if (!stored) {
      return {
        downloadUrl: null,
        generatedAt: new Date().toISOString(),
        storageConfigured: false as const,
      };
    }

    await db.update(payments).set({ storage_path: stored }).where(eq(payments.id, paymentId));
    const signed = await getSignedUrl(stored);
    return {
      downloadUrl: signed ?? stored,
      generatedAt: new Date().toISOString(),
      storageConfigured: true as const,
    };
  }
}

export const outboundPaymentService = new OutboundPaymentService();

import { eq } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { invoices, invoiceItems, payments, stockLedger } from "../../db/schema/index.js";
import {
  ICreateInvoiceItem,
  IInvoiceLineItem,
  IInvoiceListFilters,
  ITaxBreakdown,
} from "../../interfaces/index.js";
import {
  moneyAdd,
  moneySubtract,
  moneyMultiply,
  moneyPercent,
  moneySum,
  moneyNegate,
  moneyCompare,
  toMoneyString,
} from "../../utils/money.js";
import { auditService } from "../audit/service.js";
import { businessRepository } from "../business/repository.js";
import { productRepository } from "../inventory/repository.js";
import { partyRepository } from "../parties/repository.js";
import { subscriptionService } from "../subscription/service.js";
import { invoiceRepository } from "./repository.js";

export class InvoiceService {
  /**
   * Derive the financial year string from the invoice date and the business's
   * configured FY start month. E.g. if FY starts in April (month 4) and the
   * invoice date is 2025-06-15, the FY is "2025-2026".
   * If the invoice date is 2026-02-10 (before April), the FY is "2025-2026".
   */
  private computeFinancialYear(invoiceDate: Date, fyStartMonth: number): string {
    const month = invoiceDate.getMonth() + 1; // 1-based
    const year = invoiceDate.getFullYear();
    if (month >= fyStartMonth) {
      return `${year}-${year + 1}`;
    }
    return `${year - 1}-${year}`;
  }

  private async getOwnedInvoice(invoiceId: number, businessId: number) {
    const invoice = await invoiceRepository.findOne([
      eq(invoices.id, invoiceId),
      eq(invoices.business_id, businessId),
    ]);
    if (!invoice) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    return invoice;
  }

  /**
   * Calculate tax based on business state, party state, and product tax rates
   * GST Logic: Same state = SGST + CGST, Different state = IGST
   * WHY: All arithmetic uses money utility to avoid float precision loss.
   */
  private calculateTax(
    lineAmount: string,
    business: { state: string | null },
    party: { state: string | null },
    product: { cgst_rate: string | null; sgst_rate: string | null; igst_rate: string | null }
  ): ITaxBreakdown {
    const businessState = business.state?.trim();
    const partyState = party.state?.trim();
    const isSameState = !!(businessState && partyState && businessState === partyState);

    if (isSameState) {
      const cgstRate = toMoneyString(product.cgst_rate);
      const sgstRate = toMoneyString(product.sgst_rate);
      return {
        cgstRate,
        sgstRate,
        igstRate: "0",
        cgstAmount: moneyPercent(lineAmount, cgstRate),
        sgstAmount: moneyPercent(lineAmount, sgstRate),
        igstAmount: "0.00",
      };
    } else {
      const igstRate = toMoneyString(product.igst_rate);
      return {
        cgstRate: "0",
        sgstRate: "0",
        igstRate,
        cgstAmount: "0.00",
        sgstAmount: "0.00",
        igstAmount: moneyPercent(lineAmount, igstRate),
      };
    }
  }

  async createInvoice(
    businessId: number,
    partyId: number,
    invoiceDate: string,
    dueDate: string | undefined,
    items: ICreateInvoiceItem[],
    discountAmount: string | undefined,
    discountPercent: string | undefined,
    notes: string | undefined,
    createdBy: number,
    actorRole?: string
  ) {
    // Check subscription invoice limit
    try {
      const withinLimit = await subscriptionService.checkInvoiceLimit(businessId);
      if (!withinLimit) {
        throw new ApiError(403, "Invoice limit exceeded for current subscription plan", {
          code: ErrorCode.INVOICE_LIMIT_EXCEEDED,
        });
      }
    } catch (error) {
      // If no subscription found, allow (free tier / no plan setup yet)
      if (error instanceof ApiError && error.statusCode === 403) throw error;
    }

    // Fetch business and party
    const business = await businessRepository.findById(businessId);
    if (!business) {
      throw new ApiError(404, "Business not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const party = await partyRepository.findById(partyId);
    if (!party || party.business_id !== businessId) {
      throw new ApiError(404, "Party not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    // Generate financial-year-scoped invoice number.
    const financialYear = this.computeFinancialYear(
      new Date(invoiceDate),
      business.financial_year_start
    );
    const invoiceNumber = await invoiceRepository.getNextInvoiceNumber(businessId, financialYear);

    // Calculate line totals and taxes using decimal-safe money math
    const lineItems: IInvoiceLineItem[] = [];

    for (const item of items) {
      const product = await productRepository.findById(item.productId);
      if (!product || product.business_id !== businessId) {
        throw new ApiError(404, `Product ${item.productId} not found`, {
          code: ErrorCode.NOT_FOUND,
        });
      }

      const itemDiscountPct = item.discountPercent ?? "0";
      // lineTotal = quantity * unitPrice * (100 - discountPercent) / 100
      const grossAmount = moneyMultiply(item.unitPrice, item.quantity);
      const discountFraction = moneySubtract("100.00", toMoneyString(itemDiscountPct));
      const lineTotal = moneyPercent(grossAmount, discountFraction);
      const itemDiscountAmount = moneySubtract(grossAmount, lineTotal);

      const tax = this.calculateTax(lineTotal, business, party, product);

      lineItems.push({
        product: {
          id: product.id,
          name: product.name,
          hsn_code: product.hsn_code,
          sac_code: product.sac_code,
        },
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountPercent: itemDiscountPct,
        discountAmount: itemDiscountAmount,
        lineTotal,
        tax,
      });
    }

    const subTotal = moneySum(lineItems.map((li) => li.lineTotal));

    // Apply invoice-level discount
    const invDiscountPct = discountPercent || "0";
    const invDiscountAmt = discountAmount || "0";
    const afterPercentDiscount = moneySubtract(subTotal, moneyPercent(subTotal, invDiscountPct));
    const finalSubTotal = moneySubtract(afterPercentDiscount, invDiscountAmt);

    // Calculate total tax across all items
    const totalCgst = moneySum(lineItems.map((li) => li.tax.cgstAmount));
    const totalSgst = moneySum(lineItems.map((li) => li.tax.sgstAmount));
    const totalIgst = moneySum(lineItems.map((li) => li.tax.igstAmount));
    const totalTax = moneyAdd(moneyAdd(totalCgst, totalSgst), totalIgst);

    const totalAmount = moneyAdd(finalSubTotal, totalTax);

    // Use transaction for atomicity
    const invoice = await invoiceRepository.transaction(async (tx) => {
      const invoiceResult = await tx
        .insert(invoices)
        .values({
          business_id: businessId,
          party_id: partyId,
          invoice_number: invoiceNumber,
          invoice_date: new Date(invoiceDate),
          due_date: dueDate ? new Date(dueDate) : null,
          financial_year: financialYear,
          status: "DRAFT",
          sub_total: finalSubTotal,
          discount_amount: invDiscountAmt,
          discount_percent: invDiscountPct,
          cgst_amount: totalCgst,
          sgst_amount: totalSgst,
          igst_amount: totalIgst,
          total_tax: totalTax,
          total_amount: totalAmount,
          paid_amount: "0",
          notes: notes || null,
          created_by: createdBy,
        })
        .returning();

      const inv = invoiceResult[0];

      // Create invoice items in batch
      for (const li of lineItems) {
        await tx.insert(invoiceItems).values({
          invoice_id: inv.id,
          product_id: li.product.id,
          quantity: li.quantity,
          unit_price: li.unitPrice,
          discount_percent: li.discountPercent,
          discount_amount: li.discountAmount,
          line_total: li.lineTotal,
          cgst_rate: li.tax.cgstRate,
          sgst_rate: li.tax.sgstRate,
          igst_rate: li.tax.igstRate,
          cgst_amount: li.tax.cgstAmount,
          sgst_amount: li.tax.sgstAmount,
          igst_amount: li.tax.igstAmount,
        });
      }

      return inv;
    });

    // Increment subscription invoice counter
    try {
      const { subscriptionRepository } = await import("../subscription/repository.js");
      await subscriptionRepository.incrementInvoiceCount(businessId);
    } catch {
      // Non-critical — don't fail invoice creation if counter update fails
    }

    // Audit log
    await auditService.logAction(
      businessId,
      createdBy,
      "CREATE",
      "INVOICE",
      invoice.id,
      {
        invoiceNumber,
        totalAmount,
        partyId,
      },
      actorRole
    );

    return invoice;
  }

  async getInvoice(invoiceId: number, businessId: number) {
    const invoice = await invoiceRepository.getInvoiceWithItems(invoiceId);

    if (!invoice || invoice.business_id !== businessId) {
      throw new ApiError(404, "Invoice not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    return invoice;
  }

  async listInvoices(businessId: number, filters: IInvoiceListFilters = {}) {
    const result = await invoiceRepository.getInvoicesByBusiness(businessId, {
      status: filters.status,
      startDate: filters.startDate ? new Date(filters.startDate) : undefined,
      endDate: filters.endDate ? new Date(filters.endDate) : undefined,
      limit: filters.limit || 50,
      offset: filters.offset || 0,
    });
    return result;
  }

  async updateInvoice(
    invoiceId: number,
    businessId: number,
    updates: {
      partyId?: number;
      invoiceDate?: string;
      dueDate?: string;
      notes?: string;
      discountAmount?: string;
      discountPercent?: string;
    },
    userId: number,
    actorRole?: string
  ) {
    const invoice = await this.getOwnedInvoice(invoiceId, businessId);

    // Immutability guard: FINAL and CANCELLED invoices cannot be edited
    if (invoice.status === "FINAL") {
      throw new ApiError(409, "Finalized invoices cannot be modified", {
        code: ErrorCode.FINALIZED_INVOICE_IMMUTABLE,
      });
    }

    if (invoice.status === "CANCELLED") {
      throw new ApiError(409, "Cancelled invoices cannot be modified", {
        code: ErrorCode.CONFLICT,
      });
    }

    const updateData: Record<string, unknown> = { updated_at: new Date() };
    if (updates.partyId !== undefined) updateData.party_id = updates.partyId;
    if (updates.invoiceDate !== undefined) updateData.invoice_date = new Date(updates.invoiceDate);
    if (updates.dueDate !== undefined) updateData.due_date = new Date(updates.dueDate);
    if (updates.notes !== undefined) updateData.notes = updates.notes;
    if (updates.discountAmount !== undefined) updateData.discount_amount = updates.discountAmount;
    if (updates.discountPercent !== undefined)
      updateData.discount_percent = updates.discountPercent;

    // Recalculate totals when discount changes — uses decimal-safe money math
    if (updates.discountAmount !== undefined || updates.discountPercent !== undefined) {
      // Get items to compute original pre-discount sub_total
      const invoiceDetail = await invoiceRepository.getInvoiceWithItems(invoiceId);
      if (invoiceDetail?.items) {
        const rawSubTotal = moneySum(invoiceDetail.items.map((item) => item.line_total));
        const newDiscountPercent = updates.discountPercent ?? invoice.discount_percent ?? "0";
        const newDiscountAmount = updates.discountAmount ?? invoice.discount_amount ?? "0";

        const afterPercentDiscount = moneySubtract(
          rawSubTotal,
          moneyPercent(rawSubTotal, newDiscountPercent)
        );
        const finalSubTotal = moneySubtract(afterPercentDiscount, newDiscountAmount);

        const totalTax = toMoneyString(invoice.total_tax);
        const totalAmount = moneyAdd(finalSubTotal, totalTax);

        updateData.sub_total = finalSubTotal;
        updateData.total_amount = totalAmount;
      }
    }

    const result = await invoiceRepository.update(invoiceId, updateData);
    if (!result) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "INVOICE",
      invoiceId,
      updates,
      actorRole
    );

    return result;
  }

  /**
   * Finalize an invoice. This is idempotent:
   * - If the invoice is already FINAL, return it as-is (no error).
   * - If the invoice is DRAFT, atomically set status=FINAL and deduct stock.
   * WHY: Idempotent finalization prevents duplicate stock deductions on retries.
   */
  async finalizeInvoice(invoiceId: number, businessId: number, userId: number, actorRole?: string) {
    const invoice = await this.getOwnedInvoice(invoiceId, businessId);

    // Idempotent: already FINAL → return as-is, no side effects
    if (invoice.status === "FINAL") {
      return invoice;
    }

    if (invoice.status !== "DRAFT") {
      throw new ApiError(409, "Only draft invoices can be finalized", {
        code: ErrorCode.CONFLICT,
      });
    }

    // Use transaction: finalize + stock deduction must be atomic
    const finalized = await invoiceRepository.transaction(async (tx) => {
      // Finalize invoice
      const result = await tx
        .update(invoices)
        .set({
          status: "FINAL",
          finalized_at: new Date(),
          updated_at: new Date(),
        })
        .where(eq(invoices.id, invoiceId))
        .returning();

      // Get items and deduct stock
      const items = await tx
        .select()
        .from(invoiceItems)
        .where(eq(invoiceItems.invoice_id, invoiceId));

      for (const item of items) {
        await tx.insert(stockLedger).values({
          business_id: businessId,
          product_id: item.product_id,
          movement_type: "SALE",
          quantity: moneyNegate(item.quantity),
          reference_id: invoiceId,
          reference_type: "INVOICE",
        });
      }

      return result[0];
    });

    // Audit log
    await auditService.logAction(
      businessId,
      userId,
      "FINALIZE",
      "INVOICE",
      invoiceId,
      {
        invoiceNumber: invoice.invoice_number,
        totalAmount: invoice.total_amount,
      },
      actorRole
    );

    return finalized;
  }

  async recordPayment(
    invoiceId: number,
    businessId: number,
    amount: string,
    paymentMethod: string,
    userId: number,
    referenceNumber?: string,
    notes?: string,
    actorRole?: string
  ) {
    const invoice = await this.getOwnedInvoice(invoiceId, businessId);

    if (invoice.status === "CANCELLED") {
      throw new ApiError(409, "Cannot record payment on cancelled invoice", {
        code: ErrorCode.CONFLICT,
      });
    }

    // Overpayment check — uses decimal-safe comparison
    const currentPaid = toMoneyString(invoice.paid_amount);
    const newPaid = moneyAdd(currentPaid, amount);
    const totalAmount = toMoneyString(invoice.total_amount);
    if (moneyCompare(newPaid, totalAmount) > 0) {
      throw new ApiError(400, "Payment would exceed invoice total amount", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    // Use transaction: payment + paid_amount update must be atomic
    const payment = await invoiceRepository.transaction(async (tx) => {
      const paymentResult = await tx
        .insert(payments)
        .values({
          invoice_id: invoiceId,
          amount,
          payment_method: paymentMethod,
          reference_number: referenceNumber,
          notes,
        })
        .returning();

      await tx
        .update(invoices)
        .set({
          paid_amount: newPaid,
          updated_at: new Date(),
        })
        .where(eq(invoices.id, invoiceId));

      return paymentResult[0];
    });

    // Audit log
    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "PAYMENT",
      payment.id,
      {
        invoiceId,
        amount,
        paymentMethod,
      },
      actorRole
    );

    return payment;
  }

  async cancelInvoice(invoiceId: number, businessId: number, userId: number, actorRole?: string) {
    const invoice = await this.getOwnedInvoice(invoiceId, businessId);

    if (invoice.status === "FINAL") {
      throw new ApiError(409, "Cannot cancel finalized invoice. Use credit notes instead.", {
        code: ErrorCode.FINALIZED_INVOICE_IMMUTABLE,
      });
    }

    if (invoice.status === "CANCELLED") {
      throw new ApiError(409, "Invoice is already cancelled", {
        code: ErrorCode.CONFLICT,
      });
    }

    const cancelled = await invoiceRepository.deleteInvoice(invoiceId);
    if (!cancelled) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });

    // Audit log
    await auditService.logAction(
      businessId,
      userId,
      "CANCEL",
      "INVOICE",
      invoiceId,
      {
        invoiceNumber: invoice.invoice_number,
      },
      actorRole
    );

    return cancelled;
  }
}

export const invoiceService = new InvoiceService();

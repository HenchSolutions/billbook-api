import { eq } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants";
import { invoices, invoiceItems, payments, stockLedger } from "../../db/schema";
import {
  ICreateInvoiceItem,
  IInvoiceLineItem,
  IInvoiceListFilters,
  ITaxBreakdown,
} from "../../interfaces";
import { auditService } from "../audit/service";
import { businessRepository } from "../business/repository";
import { productRepository } from "../inventory/repository";
import { partyRepository } from "../parties/repository";
import { subscriptionService } from "../subscription/service";
import { invoiceRepository } from "./repository";

export class InvoiceService {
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
   */
  private calculateTax(
    lineAmount: number,
    business: { state: string | null },
    party: { state: string | null },
    product: { cgst_rate: string | null; sgst_rate: string | null; igst_rate: string | null }
  ): ITaxBreakdown {
    const businessState = business.state?.trim();
    const partyState = party.state?.trim();
    const isSameState = !!(businessState && partyState && businessState === partyState);

    if (isSameState) {
      const cgstRate = parseFloat(product.cgst_rate ?? "0");
      const sgstRate = parseFloat(product.sgst_rate ?? "0");
      return {
        cgstRate: cgstRate.toString(),
        sgstRate: sgstRate.toString(),
        igstRate: "0",
        cgstAmount: ((lineAmount * cgstRate) / 100).toFixed(2),
        sgstAmount: ((lineAmount * sgstRate) / 100).toFixed(2),
        igstAmount: "0.00",
      };
    } else {
      const igstRate = parseFloat(product.igst_rate ?? "0");
      return {
        cgstRate: "0",
        sgstRate: "0",
        igstRate: igstRate.toString(),
        cgstAmount: "0.00",
        sgstAmount: "0.00",
        igstAmount: ((lineAmount * igstRate) / 100).toFixed(2),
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
    createdBy: number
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

    // Generate invoice number
    const invoiceNumber = await invoiceRepository.getNextInvoiceNumber(businessId);

    // Calculate line totals and taxes
    let subTotal = 0;
    const lineItems: IInvoiceLineItem[] = [];

    for (const item of items) {
      const product = await productRepository.findById(item.productId);
      if (!product || product.business_id !== businessId) {
        throw new ApiError(404, `Product ${item.productId} not found`, {
          code: ErrorCode.NOT_FOUND,
        });
      }

      const quantity = item.quantity;
      const unitPrice = parseFloat(item.unitPrice);
      const itemDiscount = item.discountPercent ?? 0;

      const lineTotal = (quantity * unitPrice * (100 - itemDiscount)) / 100;
      subTotal += lineTotal;

      const tax = this.calculateTax(lineTotal, business, party, product);

      lineItems.push({
        product: {
          id: product.id,
          name: product.name,
          hsn_code: product.hsn_code,
          sac_code: product.sac_code,
        },
        quantity: item.quantity.toString(),
        unitPrice: item.unitPrice,
        discountPercent: (item.discountPercent ?? 0).toString(),
        discountAmount: ((quantity * unitPrice * itemDiscount) / 100).toFixed(2),
        lineTotal: lineTotal.toFixed(2),
        tax,
      });
    }

    // Apply invoice-level discount
    const finalSubTotal =
      (subTotal * (100 - (discountPercent ? parseFloat(discountPercent) : 0))) / 100 -
      (discountAmount ? parseFloat(discountAmount) : 0);

    // Calculate total tax across all items
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    lineItems.forEach((li) => {
      totalCgst += parseFloat(li.tax.cgstAmount);
      totalSgst += parseFloat(li.tax.sgstAmount);
      totalIgst += parseFloat(li.tax.igstAmount);
    });

    const totalAmount = (finalSubTotal + totalCgst + totalSgst + totalIgst).toFixed(2);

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
          status: "DRAFT",
          sub_total: finalSubTotal.toFixed(2),
          discount_amount: discountAmount || "0",
          discount_percent: discountPercent || "0",
          cgst_amount: totalCgst.toFixed(2),
          sgst_amount: totalSgst.toFixed(2),
          igst_amount: totalIgst.toFixed(2),
          total_tax: (totalCgst + totalSgst + totalIgst).toFixed(2),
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
      const { subscriptionRepository } = await import("../subscription/repository");
      await subscriptionRepository.incrementInvoiceCount(businessId);
    } catch {
      // Non-critical — don't fail invoice creation if counter update fails
    }

    // Audit log
    await auditService.logAction(businessId, createdBy, "CREATE", "INVOICE", invoice.id, {
      invoiceNumber,
      totalAmount,
      partyId,
    });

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
    return invoiceRepository.getInvoicesByBusiness(businessId, {
      status: filters.status,
      startDate: filters.startDate ? new Date(filters.startDate) : undefined,
      endDate: filters.endDate ? new Date(filters.endDate) : undefined,
      limit: filters.limit || 50,
      offset: filters.offset || 0,
    });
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
    userId: number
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

    const result = await invoiceRepository.update(invoiceId, updateData);
    if (!result) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(businessId, userId, "UPDATE", "INVOICE", invoiceId, updates);

    return result;
  }

  async finalizeInvoice(invoiceId: number, businessId: number, userId: number) {
    const invoice = await this.getOwnedInvoice(invoiceId, businessId);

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
          quantity: (-parseFloat(item.quantity)).toString(),
          reference_id: invoiceId,
          reference_type: "INVOICE",
        });
      }

      return result[0];
    });

    // Audit log
    await auditService.logAction(businessId, userId, "FINALIZE", "INVOICE", invoiceId, {
      invoiceNumber: invoice.invoice_number,
      totalAmount: invoice.total_amount,
    });

    return finalized;
  }

  async recordPayment(
    invoiceId: number,
    businessId: number,
    amount: string,
    paymentMethod: string,
    userId: number,
    referenceNumber?: string,
    notes?: string
  ) {
    const invoice = await this.getOwnedInvoice(invoiceId, businessId);

    if (invoice.status === "CANCELLED") {
      throw new ApiError(409, "Cannot record payment on cancelled invoice", {
        code: ErrorCode.CONFLICT,
      });
    }

    // Overpayment check
    const currentPaid = parseFloat(invoice.paid_amount || "0");
    const newPaid = currentPaid + parseFloat(amount);
    const totalAmount = parseFloat(invoice.total_amount);
    if (newPaid > totalAmount) {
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
          paid_amount: newPaid.toFixed(2),
          updated_at: new Date(),
        })
        .where(eq(invoices.id, invoiceId));

      return paymentResult[0];
    });

    // Audit log
    await auditService.logAction(businessId, userId, "CREATE", "PAYMENT", payment.id, {
      invoiceId,
      amount,
      paymentMethod,
    });

    return payment;
  }

  async cancelInvoice(invoiceId: number, businessId: number, userId: number) {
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
    await auditService.logAction(businessId, userId, "CANCEL", "INVOICE", invoiceId, {
      invoiceNumber: invoice.invoice_number,
    });

    return cancelled;
  }
}

export const invoiceService = new InvoiceService();

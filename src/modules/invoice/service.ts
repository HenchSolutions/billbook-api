import { and, eq, inArray, sql } from "drizzle-orm";
import type { InferSelectModel } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import {
  INVOICE_STATUS_DRAFT,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
  type InvoiceType,
} from "../../constants/index.js";
import { db } from "../../db/client.js";
import {
  businessSettings,
  invoices,
  invoiceItems,
  items,
  payments,
  stockEntries,
  stockLedger,
} from "../../db/schema/index.js";
import {
  ICreateInvoiceItem,
  IInvoiceLineItem,
  IInvoiceListFilters,
  ITaxBreakdown,
} from "../../interfaces/index.js";
import { renderInvoicePdf } from "../../utils/invoice-pdf.js";
import {
  moneyAdd,
  moneySubtract,
  moneyMultiply,
  moneyPercent,
  moneySum,
  moneyNegate,
  moneyCompare,
  moneyIsZero,
  toMoneyString,
} from "../../utils/money.js";
import {
  getProfileCompletion,
  MIN_PROFILE_COMPLETION_FOR_INVOICE,
} from "../../utils/profile-completion.js";
import { getClientIpFromContext } from "../../utils/request-context.js";
import { getSignedUrl, uploadFile } from "../../utils/storage.js";
import { checkLowStockAlert } from "../alerts/service.js";
import { auditService } from "../audit/service.js";
import { businessRepository } from "../business/repository.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { partyRepository } from "../parties/repository.js";
import { subscriptionService } from "../subscription/service.js";
import { invoiceRepository } from "./repository.js";

type InvoiceWithItems = NonNullable<
  Awaited<ReturnType<typeof invoiceRepository.getInvoiceWithItems>>
>;
type InvoiceItemRow = InferSelectModel<typeof invoiceItems>;

function buildRateLabel(values: Array<string | null | undefined>): string {
  const rates = new Set<string>();
  for (const v of values) {
    const normalized = toMoneyString(v);
    if (normalized !== "0.00") rates.add(normalized);
  }
  if (rates.size === 0) return "0%";
  if (rates.size === 1) return `${Array.from(rates)[0]}%`;
  return "Varies";
}

type StockItemRow = { id: number; name: string; type: string };
type StockEntryWithItemRow = {
  entryId: number;
  itemId: number;
  itemName: string;
  itemType: string;
  itemHsnCode: string | null;
  itemSacCode: string | null;
  itemCgstRate: string | null;
  itemSgstRate: string | null;
  itemIgstRate: string | null;
  sellingPrice: string | null;
};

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
   * Calculate tax based on business state, party state, and item tax rates
   * GST Logic: Same state = SGST + CGST, Different state = IGST
   * WHY: All arithmetic uses money utility to avoid float precision loss.
   */
  private calculateTax(
    lineAmount: string,
    business: { state: string | null },
    party: { state: string | null },
    item: { cgst_rate: string | null; sgst_rate: string | null; igst_rate: string | null }
  ): ITaxBreakdown {
    const businessState = business.state?.trim();
    const partyState = party.state?.trim();
    const isSameState = !!(businessState && partyState && businessState === partyState);

    if (isSameState) {
      const cgstRate = toMoneyString(item.cgst_rate);
      const sgstRate = toMoneyString(item.sgst_rate);
      return {
        cgstRate,
        sgstRate,
        igstRate: "0",
        cgstAmount: moneyPercent(lineAmount, cgstRate),
        sgstAmount: moneyPercent(lineAmount, sgstRate),
        igstAmount: "0.00",
      };
    } else {
      const igstRate = toMoneyString(item.igst_rate);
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

  /**
   * Resolve stock entries and build tax-aware line items (create + draft update).
   */
  private async buildLineItemsFromStockInput(
    businessId: number,
    business: { state: string | null },
    party: { state: string | null },
    invoiceItemsInput: ICreateInvoiceItem[]
  ): Promise<IInvoiceLineItem[]> {
    const stockEntryIds = [...new Set(invoiceItemsInput.map((i) => i.stockEntryId))];
    const stockEntryRows: StockEntryWithItemRow[] = stockEntryIds.length
      ? ((await db
          .select({
            entryId: stockEntries.id,
            itemId: items.id,
            itemName: items.name,
            itemType: items.type,
            itemHsnCode: items.hsn_code,
            itemSacCode: items.sac_code,
            itemCgstRate: items.cgst_rate,
            itemSgstRate: items.sgst_rate,
            itemIgstRate: items.igst_rate,
            sellingPrice: stockEntries.selling_price,
          })
          .from(stockEntries)
          .innerJoin(items, eq(items.id, stockEntries.item_id))
          .where(
            and(
              eq(stockEntries.business_id, businessId),
              eq(items.business_id, businessId),
              eq(items.is_active, true),
              inArray(stockEntries.id, stockEntryIds)
            )
          )) as StockEntryWithItemRow[])
      : [];
    const stockEntryMap = new Map(stockEntryRows.map((r) => [r.entryId, r]));
    for (const id of stockEntryIds) {
      if (!stockEntryMap.has(id)) {
        throw new ApiError(404, `Stock entry ${id} not found`, { code: ErrorCode.NOT_FOUND });
      }
    }

    const lineItems: IInvoiceLineItem[] = [];
    for (const item of invoiceItemsInput) {
      const stockEntry = stockEntryMap.get(item.stockEntryId);
      const master = stockEntry
        ? {
            id: stockEntry.itemId,
            name: stockEntry.itemName,
            type: stockEntry.itemType,
            hsn_code: stockEntry.itemHsnCode,
            sac_code: stockEntry.itemSacCode,
            cgst_rate: stockEntry.itemCgstRate,
            sgst_rate: stockEntry.itemSgstRate,
            igst_rate: stockEntry.itemIgstRate,
          }
        : null;
      if (!master) {
        throw new ApiError(404, `Stock entry ${item.stockEntryId} not found`, {
          code: ErrorCode.NOT_FOUND,
        });
      }

      const lineUnitPrice = item.unitPrice ?? stockEntry?.sellingPrice ?? "0.00";

      const itemDiscountPct = item.discountPercent ?? "0";
      const grossAmount = moneyMultiply(lineUnitPrice, item.quantity);
      const discountFraction = moneySubtract("100.00", toMoneyString(itemDiscountPct));
      const lineTotal = moneyPercent(grossAmount, discountFraction);
      const itemDiscountAmount = moneySubtract(grossAmount, lineTotal);

      const tax = this.calculateTax(lineTotal, business, party, master);

      lineItems.push({
        item: {
          id: master.id,
          name: master.name,
          hsn_code: master.hsn_code,
          sac_code: master.sac_code,
        },
        stockEntryId: item.stockEntryId,
        quantity: item.quantity,
        unitPrice: lineUnitPrice,
        discountPercent: itemDiscountPct,
        discountAmount: itemDiscountAmount,
        lineTotal,
        tax,
      });
    }
    return lineItems;
  }

  private async buildInvoicePdfData(invoice: InvoiceWithItems, businessId: number) {
    const business = await businessRepository.findById(businessId);
    if (!business) {
      throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    }

    const party = await partyRepository.findById(invoice.party_id);
    if (!party || party.business_id !== businessId) {
      throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    }

    const itemRows: InvoiceItemRow[] = invoice.items || [];
    const itemIds: number[] = Array.from(new Set(itemRows.map((row) => row.item_id)));
    const itemMasterRows: Array<{
      id: number;
      name: string;
      hsnCode: string | null;
      sacCode: string | null;
    }> = itemIds.length
      ? ((await db
          .select({
            id: items.id,
            name: items.name,
            hsnCode: items.hsn_code,
            sacCode: items.sac_code,
          })
          .from(items)
          .where(and(eq(items.business_id, businessId), inArray(items.id, itemIds)))) as Array<{
          id: number;
          name: string;
          hsnCode: string | null;
          sacCode: string | null;
        }>)
      : [];
    const itemMap = new Map<
      number,
      { name: string; hsnCode: string | null; sacCode: string | null }
    >(
      itemMasterRows.map((row) => [
        row.id,
        { name: row.name, hsnCode: row.hsnCode, sacCode: row.sacCode },
      ])
    );

    const itemsForPdf = itemRows.map((row) => {
      const cgst = toMoneyString(row.cgst_amount);
      const sgst = toMoneyString(row.sgst_amount);
      const igst = toMoneyString(row.igst_amount);
      const taxAmount = moneyAdd(moneyAdd(cgst, sgst), igst);
      const lineTotal = toMoneyString(row.line_total);
      const taxableAmount = moneySubtract(lineTotal, taxAmount);
      const master = itemMap.get(row.item_id);
      const discountPercent = row.discount_percent ?? "0";
      const discountAmount = toMoneyString(row.discount_amount ?? "0");
      const batchLabel = row.stock_entry_id != null ? `Batch #${row.stock_entry_id}` : undefined;
      return {
        name: master?.name ?? `Item ${row.item_id}`,
        batchLabel: batchLabel ?? null,
        hsnCode: master?.hsnCode ?? null,
        sacCode: master?.sacCode ?? null,
        quantity: row.quantity,
        unitPrice: row.unit_price,
        discountPercent,
        discountAmount,
        taxableAmount,
        taxAmount,
        lineTotal,
      };
    });

    const balanceDue = moneySubtract(
      toMoneyString(invoice.total_amount),
      toMoneyString(invoice.paid_amount)
    );
    const isPaid = moneyIsZero(balanceDue);

    const cgstRateLabel = buildRateLabel(itemRows.map((i) => i.cgst_rate));
    const sgstRateLabel = buildRateLabel(itemRows.map((i) => i.sgst_rate));
    const igstRateLabel = buildRateLabel(itemRows.map((i) => i.igst_rate));
    return {
      invoiceNumber: invoice.invoice_number,
      invoiceDate: invoice.invoice_date,
      dueDate: invoice.due_date,
      invoiceType: invoice.invoice_type ?? undefined,
      roundOffAmount: invoice.round_off_amount ?? undefined,
      business: {
        name: business.name,
        gstin: business.gstin,
        email: business.email,
        phone: business.phone,
        street: business.street,
        area: business.area,
        city: business.city,
        state: business.state,
        pincode: business.pincode,
        country: business.country,
        signatureUrl: business.signature_url,
        logoUrl: business.logo_url,
      },
      party: {
        name: party.name,
        gstin: party.gstin,
        email: party.email,
        phone: party.phone,
        address: party.address,
        city: party.city,
        state: party.state,
        postalCode: party.postal_code,
      },
      items: itemsForPdf,
      subTotal: invoice.sub_total,
      discountAmount: invoice.discount_amount,
      discountPercent: invoice.discount_percent,
      totalTax: invoice.total_tax,
      taxSummary: {
        cgst: { rate: cgstRateLabel, amount: toMoneyString(invoice.cgst_amount) },
        sgst: { rate: sgstRateLabel, amount: toMoneyString(invoice.sgst_amount) },
        igst: { rate: igstRateLabel, amount: toMoneyString(invoice.igst_amount) },
      },
      totalAmount: invoice.total_amount,
      paidAmount: invoice.paid_amount,
      balanceDue,
      isPaid,
      notes: invoice.notes,
    };
  }

  async createInvoice(
    businessId: number,
    partyId: number,
    invoiceType: InvoiceType,
    invoiceDate: string,
    dueDate: string | undefined,
    invoiceItemsInput: ICreateInvoiceItem[],
    discountAmount: string | undefined,
    discountPercent: string | undefined,
    roundOffAmount: string | undefined,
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

    // Require at least 75% profile completion to create invoices
    const profileCompletion = getProfileCompletion({
      name: business.name,
      country: business.country ?? null,
      phone: business.phone ?? null,
      street: business.street ?? null,
      area: business.area ?? null,
      city: business.city ?? null,
      state: business.state ?? null,
      pincode: business.pincode ?? null,
      gstin: business.gstin ?? null,
      pan: business.pan ?? null,
      business_type: business.business_type ?? null,
      industry_type: business.industry_type ?? null,
      registration_type: business.registration_type ?? null,
      logo_url: business.logo_url ?? null,
      email: business.email ?? null,
      signature_url: business.signature_url ?? null,
      extra_details: business.extra_details ?? null,
    });
    if (!profileCompletion.canCreateInvoice) {
      const addressComplete = profileCompletion.breakdown.address.complete;
      const message = !addressComplete
        ? "Business address is required to create invoices. Please add street, city, state and pincode in your profile."
        : `Complete your business profile to create invoices (currently ${profileCompletion.percentage}%). At least ${MIN_PROFILE_COMPLETION_FOR_INVOICE}% completion is required.`;
      throw new ApiError(403, message, {
        code: ErrorCode.PROFILE_INCOMPLETE,
        profileCompletionPercentage: profileCompletion.percentage,
        requiredPercentage: MIN_PROFILE_COMPLETION_FOR_INVOICE,
        addressRequired: true,
        addressComplete,
      });
    }

    const settingsRows = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.business_id, businessId))
      .limit(1);
    const settings = settingsRows[0] ?? null;

    const party = await partyRepository.findById(partyId);
    if (!party || party.business_id !== businessId) {
      throw new ApiError(404, "Party not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    // Generate financial-year-scoped invoice number.
    const fyStartMonth = settings?.financial_year_start_month ?? business.financial_year_start;
    const financialYear = this.computeFinancialYear(new Date(invoiceDate), fyStartMonth);

    const prefix = (settings?.invoice_prefix ?? "INV").trim() || "INV";
    const sequenceStart = settings?.invoice_sequence_start ?? 1;
    const invoiceNumber = await invoiceRepository.getNextInvoiceNumber(businessId, financialYear, {
      prefix,
      sequenceStart,
    });

    // Default due date (opt-in): only when default_due_days is set.
    let effectiveDueDate = dueDate;
    if (!effectiveDueDate && settings?.default_due_days != null) {
      const days = Number(settings.default_due_days);
      if (Number.isFinite(days) && days > 0) {
        const d = new Date(invoiceDate);
        d.setDate(d.getDate() + days);
        effectiveDueDate = d.toISOString();
      }
    }

    const lineItems = await this.buildLineItemsFromStockInput(
      businessId,
      business,
      party,
      invoiceItemsInput
    );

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
    const appliedRoundOff = roundOffAmount ?? "0";

    const totalAmount = moneyAdd(moneyAdd(finalSubTotal, totalTax), appliedRoundOff);

    // Use transaction for atomicity
    const invoice = await invoiceRepository.transaction(async (tx) => {
      const invoiceResult = await tx
        .insert(invoices)
        .values({
          business_id: businessId,
          party_id: partyId,
          invoice_number: invoiceNumber,
          invoice_date: new Date(invoiceDate),
          due_date: effectiveDueDate ? new Date(effectiveDueDate) : null,
          financial_year: financialYear,
          invoice_type: invoiceType,
          status: INVOICE_STATUS_DRAFT,
          sub_total: finalSubTotal,
          discount_amount: invDiscountAmt,
          discount_percent: invDiscountPct,
          round_off_amount: appliedRoundOff,
          cgst_amount: totalCgst,
          sgst_amount: totalSgst,
          igst_amount: totalIgst,
          total_tax: totalTax,
          total_amount: totalAmount,
          paid_amount: "0",
          notes: notes || null,
          created_by: createdBy,
          organization_code: business.organization_code,
          party_code: party.party_code,
          debit_credit_indicator: invoiceType.startsWith("SALE") ? "D" : "C",
          created_ip: getClientIpFromContext() ?? undefined,
        })
        .returning();

      const inv = invoiceResult[0];

      await tx.insert(invoiceItems).values(
        lineItems.map((li) => ({
          invoice_id: inv.id,
          item_id: li.item.id,
          stock_entry_id: li.stockEntryId,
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
          created_by: createdBy,
          created_ip: getClientIpFromContext() ?? undefined,
        }))
      );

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

  /**
   * Next invoice number for the create-invoice form (same FY/prefix/sequence rules as create).
   */
  async previewNextInvoiceNumber(
    businessId: number,
    opts: { financialYear?: string; invoiceDate?: string }
  ) {
    const business = await businessRepository.findById(businessId);
    if (!business) {
      throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    }

    const settingsRows = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.business_id, businessId))
      .limit(1);
    const settings = settingsRows[0] ?? null;
    const fyStartMonth = settings?.financial_year_start_month ?? business.financial_year_start;

    let financialYear: string;
    if (opts.financialYear?.trim()) {
      financialYear = opts.financialYear.trim();
    } else {
      const d = opts.invoiceDate ? new Date(opts.invoiceDate) : new Date();
      if (Number.isNaN(d.getTime())) {
        throw new ApiError(400, "Invalid invoiceDate", { code: ErrorCode.BAD_REQUEST });
      }
      financialYear = this.computeFinancialYear(d, fyStartMonth);
    }

    const prefix = (settings?.invoice_prefix ?? "INV").trim() || "INV";
    const sequenceStart = settings?.invoice_sequence_start ?? 1;
    const nextNumber = await invoiceRepository.getNextInvoiceNumber(businessId, financialYear, {
      prefix,
      sequenceStart,
    });

    return { nextNumber, financialYear };
  }

  async getInvoicePdfMetadata(invoiceId: number, businessId: number) {
    const invoice = await this.getInvoice(invoiceId, businessId);

    const storagePath = `invoices/${businessId}/${invoice.invoice_number}.pdf`;

    if (invoice.storage_path && invoice.storage_path === storagePath) {
      try {
        const signedUrl = await getSignedUrl(invoice.storage_path);
        if (signedUrl) {
          return {
            invoice,
            downloadUrl: signedUrl,
            generatedAt: new Date().toISOString(),
            storageConfigured: true,
          };
        }
      } catch {
        // DB path points to a missing bucket object (deleted, wrong env, etc.) — regenerate below.
      }
    }

    const pdfData = await this.buildInvoicePdfData(invoice, businessId);
    const pdfBytes = await renderInvoicePdf(pdfData);

    const storedPath = await uploadFile(storagePath, Buffer.from(pdfBytes), "application/pdf");
    if (!storedPath) {
      return {
        invoice,
        downloadUrl: null,
        generatedAt: new Date().toISOString(),
        storageConfigured: false,
      };
    }

    await invoiceRepository.update(invoice.id, {
      storage_path: storedPath,
    });

    const signedUrl = await getSignedUrl(storedPath);

    return {
      invoice,
      downloadUrl: signedUrl ?? storedPath,
      generatedAt: new Date().toISOString(),
      storageConfigured: true,
    };
  }

  async listInvoices(businessId: number, filters: IInvoiceListFilters = {}) {
    const result = await invoiceRepository.getInvoicesByBusiness(businessId, {
      status: filters.status,
      invoiceType: filters.invoiceType,
      partyId: filters.partyId,
      search: filters.search,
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
      invoiceType?: InvoiceType;
      invoiceDate?: string;
      dueDate?: string | null;
      notes?: string;
      discountAmount?: string;
      discountPercent?: string;
      roundOffAmount?: string;
      items?: ICreateInvoiceItem[];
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

    /** Replace all line items and recompute totals (same rules as create). */
    if (updates.items !== undefined && updates.items.length > 0) {
      const effectivePartyId = updates.partyId ?? invoice.party_id;
      const party = await partyRepository.findById(effectivePartyId);
      if (!party || party.business_id !== businessId) {
        throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
      }
      const business = await businessRepository.findById(businessId);
      if (!business) {
        throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
      }

      const lineItems = await this.buildLineItemsFromStockInput(
        businessId,
        business,
        party,
        updates.items
      );

      const invDiscountPct =
        updates.discountPercent !== undefined
          ? updates.discountPercent
          : toMoneyString(invoice.discount_percent ?? "0");
      const invDiscountAmt =
        updates.discountAmount !== undefined
          ? updates.discountAmount
          : toMoneyString(invoice.discount_amount ?? "0");
      const appliedRoundOff =
        updates.roundOffAmount !== undefined
          ? updates.roundOffAmount
          : toMoneyString(invoice.round_off_amount ?? "0");

      const rawLineSubTotal = moneySum(lineItems.map((li) => li.lineTotal));
      const afterPercentDiscount = moneySubtract(
        rawLineSubTotal,
        moneyPercent(rawLineSubTotal, invDiscountPct)
      );
      const finalSubTotal = moneySubtract(afterPercentDiscount, invDiscountAmt);

      const totalCgst = moneySum(lineItems.map((li) => li.tax.cgstAmount));
      const totalSgst = moneySum(lineItems.map((li) => li.tax.sgstAmount));
      const totalIgst = moneySum(lineItems.map((li) => li.tax.igstAmount));
      const totalTax = moneyAdd(moneyAdd(totalCgst, totalSgst), totalIgst);
      const totalAmount = moneyAdd(moneyAdd(finalSubTotal, totalTax), appliedRoundOff);

      const updatePayload: Record<string, unknown> = {
        updated_at: new Date(),
        storage_path: null,
        sub_total: finalSubTotal,
        discount_amount: invDiscountAmt,
        discount_percent: invDiscountPct,
        round_off_amount: appliedRoundOff,
        cgst_amount: totalCgst,
        sgst_amount: totalSgst,
        igst_amount: totalIgst,
        total_tax: totalTax,
        total_amount: totalAmount,
      };

      if (updates.partyId !== undefined) {
        updatePayload.party_id = updates.partyId;
        updatePayload.party_code = party.party_code;
      }
      if (updates.invoiceType !== undefined) {
        updatePayload.invoice_type = updates.invoiceType;
        updatePayload.debit_credit_indicator = updates.invoiceType.startsWith("SALE") ? "D" : "C";
      }
      if (updates.invoiceDate !== undefined) {
        updatePayload.invoice_date = new Date(updates.invoiceDate);
      }
      if (updates.dueDate !== undefined) {
        updatePayload.due_date = updates.dueDate ? new Date(updates.dueDate) : null;
      }
      if (updates.notes !== undefined) {
        updatePayload.notes = updates.notes;
      }

      const createdIp = getClientIpFromContext() ?? undefined;
      await invoiceRepository.transaction(async (tx) => {
        await tx.delete(invoiceItems).where(eq(invoiceItems.invoice_id, invoiceId));
        await tx.insert(invoiceItems).values(
          lineItems.map((li) => ({
            invoice_id: invoiceId,
            item_id: li.item.id,
            stock_entry_id: li.stockEntryId,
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
            created_by: userId,
            created_ip: createdIp,
          }))
        );
        await tx.update(invoices).set(updatePayload).where(eq(invoices.id, invoiceId));
      });

      const result = await this.getOwnedInvoice(invoiceId, businessId);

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

    const updateData: Record<string, unknown> = { updated_at: new Date(), storage_path: null };
    if (updates.partyId !== undefined) updateData.party_id = updates.partyId;
    if (updates.invoiceType !== undefined) updateData.invoice_type = updates.invoiceType;
    if (updates.invoiceDate !== undefined) updateData.invoice_date = new Date(updates.invoiceDate);
    if (updates.dueDate !== undefined)
      updateData.due_date = updates.dueDate ? new Date(updates.dueDate) : null;
    if (updates.notes !== undefined) updateData.notes = updates.notes;
    if (updates.discountAmount !== undefined) updateData.discount_amount = updates.discountAmount;
    if (updates.discountPercent !== undefined)
      updateData.discount_percent = updates.discountPercent;
    if (updates.roundOffAmount !== undefined) updateData.round_off_amount = updates.roundOffAmount;

    if (updates.partyId !== undefined) {
      const party = await partyRepository.findById(updates.partyId);
      if (!party || party.business_id !== businessId) {
        throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
      }
      updateData.party_code = party.party_code;
    }

    if (updates.invoiceType !== undefined) {
      updateData.debit_credit_indicator = updates.invoiceType.startsWith("SALE") ? "D" : "C";
    }

    // Recalculate totals when party/discount/round-off changes.
    if (
      updates.partyId !== undefined ||
      updates.discountAmount !== undefined ||
      updates.discountPercent !== undefined ||
      updates.roundOffAmount !== undefined
    ) {
      const invoiceDetail = await invoiceRepository.getInvoiceWithItems(invoiceId);
      if (invoiceDetail?.items) {
        const business = await businessRepository.findById(businessId);
        if (!business) {
          throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
        }

        const targetPartyId = updates.partyId ?? invoice.party_id;
        const party = await partyRepository.findById(targetPartyId);
        if (!party || party.business_id !== businessId) {
          throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
        }

        const itemIds = Array.from(new Set(invoiceDetail.items.map((row) => row.item_id)));
        const itemRows = itemIds.length
          ? await db
              .select({
                id: items.id,
                cgst_rate: items.cgst_rate,
                sgst_rate: items.sgst_rate,
                igst_rate: items.igst_rate,
              })
              .from(items)
              .where(and(eq(items.business_id, businessId), inArray(items.id, itemIds)))
          : [];
        const itemMap = new Map(itemRows.map((row) => [row.id, row]));

        let totalCgst = "0.00";
        let totalSgst = "0.00";
        let totalIgst = "0.00";

        if (updates.partyId !== undefined) {
          await invoiceRepository.transaction(async (tx) => {
            for (const line of invoiceDetail.items) {
              const itemMaster = itemMap.get(line.item_id);
              if (!itemMaster) continue;
              const tax = this.calculateTax(
                toMoneyString(line.line_total),
                { state: business.state },
                { state: party.state },
                {
                  cgst_rate: itemMaster.cgst_rate,
                  sgst_rate: itemMaster.sgst_rate,
                  igst_rate: itemMaster.igst_rate,
                }
              );

              totalCgst = moneyAdd(totalCgst, tax.cgstAmount);
              totalSgst = moneyAdd(totalSgst, tax.sgstAmount);
              totalIgst = moneyAdd(totalIgst, tax.igstAmount);

              await tx
                .update(invoiceItems)
                .set({
                  cgst_rate: tax.cgstRate,
                  sgst_rate: tax.sgstRate,
                  igst_rate: tax.igstRate,
                  cgst_amount: tax.cgstAmount,
                  sgst_amount: tax.sgstAmount,
                  igst_amount: tax.igstAmount,
                })
                .where(eq(invoiceItems.id, line.id));
            }
          });
        } else {
          for (const line of invoiceDetail.items) {
            totalCgst = moneyAdd(totalCgst, toMoneyString(line.cgst_amount));
            totalSgst = moneyAdd(totalSgst, toMoneyString(line.sgst_amount));
            totalIgst = moneyAdd(totalIgst, toMoneyString(line.igst_amount));
          }
        }

        const totalTax = moneyAdd(moneyAdd(totalCgst, totalSgst), totalIgst);
        const rawSubTotal = moneySum(invoiceDetail.items.map((item) => item.line_total));
        const newDiscountPercent = updates.discountPercent ?? invoice.discount_percent ?? "0";
        const newDiscountAmount = updates.discountAmount ?? invoice.discount_amount ?? "0";
        const roundOff = updates.roundOffAmount ?? invoice.round_off_amount ?? "0";

        const afterPercentDiscount = moneySubtract(
          rawSubTotal,
          moneyPercent(rawSubTotal, newDiscountPercent)
        );
        const finalSubTotal = moneySubtract(afterPercentDiscount, newDiscountAmount);
        const totalAmount = moneyAdd(moneyAdd(finalSubTotal, totalTax), roundOff);

        updateData.sub_total = finalSubTotal;
        updateData.cgst_amount = totalCgst;
        updateData.sgst_amount = totalSgst;
        updateData.igst_amount = totalIgst;
        updateData.total_tax = totalTax;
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

    // SALE_RETURN: add stock back (RETURN) + credit party (we owe customer refund).
    if (invoice.invoice_type === INVOICE_TYPE_SALE_RETURN) {
      const invoiceItemRows: InvoiceItemRow[] = await db
        .select()
        .from(invoiceItems)
        .where(eq(invoiceItems.invoice_id, invoiceId));
      const itemIds = [...new Set(invoiceItemRows.map((r) => r.item_id))];
      const itemRows =
        itemIds.length > 0
          ? await db
              .select({ id: items.id, type: items.type })
              .from(items)
              .where(and(eq(items.business_id, businessId), inArray(items.id, itemIds)))
          : [];
      const itemMap = new Map(itemRows.map((r) => [r.id, r]));

      await invoiceRepository.transaction(async (tx) => {
        await tx
          .update(invoices)
          .set({
            status: "FINAL",
            finalized_at: new Date(),
            updated_at: new Date(),
            updated_ip: getClientIpFromContext() ?? undefined,
          })
          .where(eq(invoices.id, invoiceId));

        // Party ledger: we owe customer (refund) => CREDIT party
        await partyLedgerService.appendEntry(
          {
            businessId,
            partyId: invoice.party_id,
            entryType: "INVOICE",
            referenceType: "INVOICE",
            referenceId: invoiceId,
            creditAmount: toMoneyString(invoice.total_amount),
            createdAt: new Date(),
          },
          tx
        );

        // Stock: returned items increase stock (movement_type RETURN, positive quantity)
        for (const row of invoiceItemRows) {
          const master = itemMap.get(row.item_id);
          if (!master || master.type !== "STOCK") continue;
          await tx.insert(stockLedger).values({
            business_id: businessId,
            item_id: row.item_id,
            movement_type: "RETURN",
            quantity: row.quantity,
            reference_id: invoiceId,
            reference_type: "INVOICE",
            created_by: userId,
            notes: `Sale return ${invoice.invoice_number}`,
          });
        }
      });

      const finalized = await invoiceRepository.getInvoiceWithItems(invoiceId);
      if (!finalized) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });

      await auditService.logAction(
        businessId,
        userId,
        "FINALIZE",
        "INVOICE",
        invoiceId,
        {
          invoiceNumber: invoice.invoice_number,
          invoiceType: invoice.invoice_type,
          totalAmount: invoice.total_amount,
        },
        actorRole
      );
      return finalized;
    }

    // PURCHASE_INVOICE / PURCHASE_RETURN: no stock or party ledger in this flow; just finalize
    if (invoice.invoice_type !== INVOICE_TYPE_SALE_INVOICE) {
      const finalized = await invoiceRepository.finalizeInvoice(invoiceId, undefined, {
        updatedIp: getClientIpFromContext() ?? undefined,
      });
      if (!finalized) {
        throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
      }
      await auditService.logAction(
        businessId,
        userId,
        "FINALIZE",
        "INVOICE",
        invoiceId,
        {
          invoiceNumber: invoice.invoice_number,
          invoiceType: invoice.invoice_type,
          totalAmount: invoice.total_amount,
        },
        actorRole
      );
      return finalized;
    }

    // Use transaction: finalize + stock deduction must be atomic
    const txResult = await invoiceRepository.transaction(async (tx) => {
      const invoiceItemRows: InvoiceItemRow[] = await tx
        .select()
        .from(invoiceItems)
        .where(eq(invoiceItems.invoice_id, invoiceId));

      const itemIds: number[] = Array.from(new Set(invoiceItemRows.map((row) => row.item_id)));
      const itemRows: StockItemRow[] = itemIds.length
        ? ((await tx
            .select({ id: items.id, name: items.name, type: items.type })
            .from(items)
            .where(
              and(eq(items.business_id, businessId), inArray(items.id, itemIds))
            )) as StockItemRow[])
        : [];
      const itemMap = new Map<number, StockItemRow>(itemRows.map((row) => [row.id, row]));

      const stockRequirements = new Map<number, { required: string; itemId: number }>();
      for (const row of invoiceItemRows) {
        const master = itemMap.get(row.item_id);
        if (!master) {
          throw new ApiError(404, `Item ${row.item_id} not found`, {
            code: ErrorCode.NOT_FOUND,
          });
        }

        if (master.type !== "STOCK") {
          continue;
        }

        if (!row.stock_entry_id) {
          throw new ApiError(400, "Stock entry is required for STOCK invoice lines", {
            code: ErrorCode.BAD_REQUEST,
            itemId: row.item_id,
          });
        }

        const existing = stockRequirements.get(row.stock_entry_id);
        stockRequirements.set(row.stock_entry_id, {
          itemId: row.item_id,
          required: moneyAdd(existing?.required ?? "0.00", row.quantity),
        });
      }

      // Single aggregated query for stock-entry-level availability
      const requiredStockEntryIds = [...stockRequirements.keys()];
      const availableByEntry = new Map<number, string>();
      if (requiredStockEntryIds.length > 0) {
        const availabilityRows = await tx
          .select({
            stockEntryId: stockLedger.reference_id,
            totalQuantity: sql<string>`COALESCE(SUM(CAST(${stockLedger.quantity} AS numeric)), 0)`,
          })
          .from(stockLedger)
          .where(
            and(
              eq(stockLedger.business_id, businessId),
              eq(stockLedger.reference_type, "STOCK_ENTRY"),
              inArray(stockLedger.reference_id, requiredStockEntryIds)
            )
          )
          .groupBy(stockLedger.reference_id);
        for (const row of availabilityRows) {
          if (row.stockEntryId != null) {
            availableByEntry.set(row.stockEntryId, toMoneyString(row.totalQuantity ?? 0));
          }
        }
      }
      for (const [stockEntryId, requirement] of stockRequirements) {
        const available = availableByEntry.get(stockEntryId) ?? "0";
        if (moneyCompare(available, requirement.required) < 0) {
          const master = itemMap.get(requirement.itemId);
          throw new ApiError(409, "Insufficient stock to finalize invoice", {
            code: ErrorCode.CONFLICT,
            itemId: requirement.itemId,
            itemName: master?.name,
            stockEntryId,
            required: requirement.required,
            available,
          });
        }
      }

      // Finalize invoice
      const result = await tx
        .update(invoices)
        .set({
          status: "FINAL",
          finalized_at: new Date(),
          updated_at: new Date(),
          updated_ip: getClientIpFromContext() ?? undefined,
        })
        .where(eq(invoices.id, invoiceId))
        .returning();

      // Ledger write (append-only): FINAL invoice => DEBIT
      await partyLedgerService.appendEntry(
        {
          businessId,
          partyId: invoice.party_id,
          entryType: "INVOICE",
          referenceType: "INVOICE",
          referenceId: invoiceId,
          debitAmount: toMoneyString(invoice.total_amount),
          createdAt: new Date(),
        },
        tx
      );

      const stockItemIds: number[] = [];
      for (const row of invoiceItemRows) {
        const master = itemMap.get(row.item_id);
        if (!master || master.type !== "STOCK") continue;

        await tx.insert(stockLedger).values({
          business_id: businessId,
          item_id: row.item_id,
          movement_type: "SALE",
          quantity: moneyNegate(row.quantity),
          reference_id: row.stock_entry_id ?? invoiceId,
          reference_type: row.stock_entry_id ? "STOCK_ENTRY" : "INVOICE",
          notes: `Sale invoice ${invoice.invoice_number}`,
        });
        stockItemIds.push(row.item_id);
      }

      return { invoice: result[0], stockItemIds };
    });

    const finalized = txResult.invoice;
    if (!finalized)
      throw new ApiError(500, "Finalize did not return invoice", { code: ErrorCode.BAD_REQUEST });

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

    // Low-stock alerts for STOCK items that dropped below threshold (parallel)
    await Promise.all(
      txResult.stockItemIds.map((itemId) => checkLowStockAlert(businessId, itemId))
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

    if (invoice.status !== "FINAL") {
      throw new ApiError(409, "Payments can only be recorded on finalized invoices", {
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
          business_id: businessId,
          party_id: invoice.party_id,
          invoice_id: invoiceId,
          amount,
          payment_method: paymentMethod,
          reference_number: referenceNumber,
          notes,
        })
        .returning();

      // Ledger write (append-only): payment => CREDIT
      await partyLedgerService.appendEntry(
        {
          businessId,
          partyId: invoice.party_id,
          entryType: "PAYMENT",
          referenceType: "PAYMENT",
          referenceId: paymentResult[0].id,
          creditAmount: amount,
          createdAt: paymentResult[0].created_at,
        },
        tx
      );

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

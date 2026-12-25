import { and, eq, inArray, sql } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import {
  INVOICE_STATUS_DRAFT,
  INVOICE_STATUS_FINAL,
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
  isPurchaseDocumentInvoiceType,
  type InvoiceType,
} from "../../constants/index.js";
import { db } from "../../db/client.js";
import {
  businessSettings,
  invoices,
  invoiceItems,
  items,
  parties,
  stockEntries,
  stockLedger,
} from "../../db/schema/index.js";
import { ICreateInvoiceItem, IInvoiceListFilters } from "../../types/index.js";
import type { InvoiceItemRow, StockItemRow } from "../../types/invoice-processing.types.js";
import type { DrizzleTx } from "../../utils/base-repository.js";
import { assertBusinessValidityForDocuments } from "../../utils/business-validity.js";
import { computeFinancialYear } from "../../utils/financial-year.js";
import { resolveInvoiceNumberingFromSettings } from "../../utils/invoice-numbering.js";
import { renderInvoiceHtml } from "../../utils/invoice-pdf-html.js";
import {
  moneyAdd,
  moneySubtract,
  moneyPercent,
  moneyNegate,
  moneyCompare,
  moneyIsNegative,
  toMoneyString,
} from "../../utils/money.js";
import {
  getProfileCompletion,
  MIN_PROFILE_COMPLETION_FOR_INVOICE,
} from "../../utils/profile-completion.js";
import { getClientIpFromContext } from "../../utils/request-context.js";
import { getSignedUrl, uploadFile } from "../../utils/storage.js";
import {
  parseInvoiceLineItemsForType,
  type InvoiceLineItemInput,
} from "../../utils/validation/invoice.js";
import { checkLowStockAlert } from "../alerts/service.js";
import { auditService } from "../audit/service.js";
import { businessBankAccountRepository } from "../business/bank-account.repository.js";
import { businessRepository } from "../business/repository.js";
import { findBusinessSettings } from "../business/settings.repository.js";
import { stockEntryRepository } from "../inventory/stock-entry.repository.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { partyConsigneeRepository } from "../parties/party-consignee.repository.js";
import { partyRepository } from "../parties/repository.js";
import {
  assertPurchaseLineCatalogItems,
  buildLineItemsFromStockInput,
  buildPurchaseLineItemsFromInput,
  saleLineToPersisted,
} from "./line-items.js";
import { buildInvoicePdfData } from "./pdf-data.js";
import {
  resolveInvoicePdfTemplate,
  resolveInvoicePdfTemplateForVersion,
} from "./pdf-template.service.js";
import { invoiceRepository } from "./repository.js";
import {
  batchSumFinalReturnQuantityBySourceItemIds,
  validatePurchaseReturnAgainstSourceInvoice,
  validateSaleReturnAgainstSourceInvoice,
} from "./return-source-validation.js";
import { applyInvoiceDiscountToLineTax, calculateInvoiceLineTax } from "./tax.js";

function billTotal(subTotal: string, tax: string, roundOff: string): string {
  // Rounding up goes to the next rupee at most. More would add money no item accounts for.
  if (moneyCompare(roundOff, "1.00") > 0) {
    throw new ApiError(400, "Round-off can add ₹1 at most.", { code: ErrorCode.BAD_REQUEST });
  }
  const total = moneyAdd(moneyAdd(subTotal, tax), roundOff);
  if (moneyIsNegative(total)) {
    throw new ApiError(400, "The round-off is more than the bill. Lower it and try again.", {
      code: ErrorCode.BAD_REQUEST,
    });
  }
  return total;
}

export class InvoiceService {
  private async resolveConsigneeSelection(
    partyId: number,
    consigneeId: number | null | undefined
  ): Promise<{
    partyConsigneeId: number | null;
    snapshot: {
      consignee_name: string | null;
      consignee_phone: string | null;
      consignee_email: string | null;
      consignee_address: string | null;
      consignee_city: string | null;
      consignee_state: string | null;
      consignee_postal_code: string | null;
    };
  }> {
    if (consigneeId == null) {
      return {
        partyConsigneeId: null,
        snapshot: {
          consignee_name: null,
          consignee_phone: null,
          consignee_email: null,
          consignee_address: null,
          consignee_city: null,
          consignee_state: null,
          consignee_postal_code: null,
        },
      };
    }

    const consignee = await partyConsigneeRepository.getByIdAndPartyId(consigneeId, partyId);
    if (!consignee) {
      throw new ApiError(400, "Selected consignee does not belong to this party", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    return {
      partyConsigneeId: consignee.id,
      snapshot: {
        consignee_name: consignee.consignee_name,
        consignee_phone: consignee.phone,
        consignee_email: consignee.email,
        consignee_address: consignee.address,
        consignee_city: consignee.city,
        consignee_state: consignee.state,
        consignee_postal_code: consignee.postal_code,
      },
    };
  }

  private async getOwnedInvoice(invoiceId: number, businessId: number) {
    const invoice = await invoiceRepository.findOne([
      eq(invoices.id, invoiceId),
      eq(invoices.business_id, businessId),
    ]);
    if (!invoice) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    return invoice;
  }

  /** Lock the invoice and re-read it, so a second tab or a retry can't act on a stale status. */
  private async lockInvoice(tx: DrizzleTx, invoiceId: number, businessId: number) {
    const [invoice] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.business_id, businessId)))
      .for("update");
    if (!invoice) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    return invoice;
  }

  private async lockDraft(tx: DrizzleTx, invoiceId: number, businessId: number) {
    const invoice = await this.lockInvoice(tx, invoiceId, businessId);
    if (invoice.status !== INVOICE_STATUS_DRAFT) {
      throw new ApiError(409, "This invoice is no longer a draft. Refresh to see its status.", {
        code: ErrorCode.CONFLICT,
      });
    }
    return invoice;
  }

  /** The draft to finalize, or null when another request finalized it first. */
  private async lockDraftToFinalize(tx: DrizzleTx, invoiceId: number, businessId: number) {
    const invoice = await this.lockInvoice(tx, invoiceId, businessId);
    if (invoice.status === INVOICE_STATUS_FINAL) return null;
    if (invoice.status !== INVOICE_STATUS_DRAFT) {
      throw new ApiError(409, "Only draft invoices can be finalized", {
        code: ErrorCode.CONFLICT,
      });
    }
    return invoice;
  }

  /** Lock batches before reading what is left, in id order so two finalizes can't deadlock. */
  private async lockStockEntries(tx: DrizzleTx, businessId: number, stockEntryIds: number[]) {
    await tx
      .select({ id: stockEntries.id })
      .from(stockEntries)
      .where(and(eq(stockEntries.business_id, businessId), inArray(stockEntries.id, stockEntryIds)))
      .orderBy(stockEntries.id)
      .for("update");
  }

  /**
   * @param requestedId - `undefined`: omit (only on create: use primary saved account if `autoDefaultOnOmit`).
   *   `null`: explicitly do not link a saved row (PDF may still use legacy profile bank fields).
   *   number: that saved account id.
   */
  private async resolveSaleInvoiceBankAccountId(
    businessId: number,
    invoiceType: InvoiceType,
    requestedId: number | null | undefined,
    options: { autoDefaultOnOmit: boolean }
  ): Promise<number | null> {
    if (invoiceType !== INVOICE_TYPE_SALE_INVOICE) {
      if (requestedId != null && requestedId !== undefined) {
        throw new ApiError(400, "businessBankAccountId is only allowed on SALE_INVOICE", {
          code: ErrorCode.BAD_REQUEST,
        });
      }
      return null;
    }
    if (typeof requestedId === "number") {
      const row = await businessBankAccountRepository.findByIdAndBusiness(requestedId, businessId);
      if (!row) {
        throw new ApiError(400, "Bank account not found for this business", {
          code: ErrorCode.BAD_REQUEST,
        });
      }
      return row.id;
    }
    if (requestedId === null) {
      return null;
    }
    if (options.autoDefaultOnOmit) {
      return (
        (await businessBankAccountRepository.getDefaultAccountIdForBusiness(businessId)) ?? null
      );
    }
    return null;
  }

  async createInvoice(
    businessId: number,
    partyId: number,
    consigneeId: number | null,
    invoiceType: InvoiceType,
    invoiceDate: string,
    dueDate: string | undefined,
    invoiceItemsInput: ICreateInvoiceItem[],
    discountAmount: string | undefined,
    discountPercent: string | undefined,
    roundOffAmount: string | undefined,
    notes: string | undefined,
    sellingPriceMarginPercent: string | undefined,
    sourceInvoiceId: number | undefined,
    originalBillNumber: string | undefined,
    originalBillDate: string | null | undefined,
    paymentTermsDays: number | null | undefined,
    businessBankAccountId: number | null | undefined,
    createdBy: number,
    actorRole?: string
  ) {
    const business = await businessRepository.findById(businessId);
    if (!business) {
      throw new ApiError(404, "Business not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    assertBusinessValidityForDocuments(business);

    const bankDetailsSatisfiedBySavedAccounts =
      await businessBankAccountRepository.hasCompleteBankDetailsRecord(businessId);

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
      transfer_modes: business.transfer_modes ?? null,
      bankDetailsSatisfiedBySavedAccounts,
    });
    if (!profileCompletion.canCreateInvoice) {
      const addressComplete = profileCompletion.breakdown.address.complete;
      const bankDetailsComplete = profileCompletion.breakdown.bankDetails.complete;
      const message = !addressComplete
        ? "Business address is required to create invoices. Please add street, city, state and pincode in your profile."
        : !bankDetailsComplete
          ? "Business bank details are required to create invoices. Add at least one bank account under Business → Bank accounts (all required fields)."
          : `Complete your business profile to create invoices (currently ${profileCompletion.percentage}%). At least ${MIN_PROFILE_COMPLETION_FOR_INVOICE}% completion is required.`;
      throw new ApiError(403, message, {
        code: ErrorCode.PROFILE_INCOMPLETE,
        profileCompletionPercentage: profileCompletion.percentage,
        requiredPercentage: MIN_PROFILE_COMPLETION_FOR_INVOICE,
        addressRequired: true,
        addressComplete,
        bankDetailsRequired: true,
        bankDetailsComplete,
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

    const fyStartMonth = settings?.financial_year_start_month ?? business.financial_year_start;
    const financialYear = computeFinancialYear(new Date(invoiceDate), fyStartMonth);

    const { prefix, sequenceStart } = resolveInvoiceNumberingFromSettings(settings, invoiceType);
    const invoiceNumber = await invoiceRepository.getNextInvoiceNumber(businessId, financialYear, {
      prefix,
      sequenceStart,
      invoiceType,
    });
    const resolvedTemplate = await resolveInvoicePdfTemplate(businessId);

    let effectiveDueDate = dueDate;
    if (!effectiveDueDate && settings?.default_due_days != null) {
      const days = Number(settings.default_due_days);
      if (Number.isFinite(days) && days > 0) {
        const d = new Date(invoiceDate);
        d.setDate(d.getDate() + days);
        effectiveDueDate = d.toISOString();
      }
    }

    if (isPurchaseDocumentInvoiceType(invoiceType)) {
      await assertPurchaseLineCatalogItems(businessId, invoiceItemsInput as InvoiceLineItemInput[]);
    }

    const defaultSellingMarginFromSettings =
      settings?.default_selling_price_margin_percent != null
        ? toMoneyString(settings.default_selling_price_margin_percent)
        : null;
    const effectivePurchaseMargin = isPurchaseDocumentInvoiceType(invoiceType)
      ? (sellingPriceMarginPercent ?? defaultSellingMarginFromSettings ?? null)
      : null;

    const persistedLines = isPurchaseDocumentInvoiceType(invoiceType)
      ? buildPurchaseLineItemsFromInput(
          businessId,
          business,
          party,
          invoiceItemsInput,
          effectivePurchaseMargin
        )
      : (await buildLineItemsFromStockInput(businessId, business, party, invoiceItemsInput)).map(
          saleLineToPersisted
        );

    const returnLinesForSource = persistedLines.map((li) => ({
      quantity: li.quantity,
      stockEntryId: li.stockEntryId,
      sourceInvoiceItemId: li.sourceInvoiceItemId,
      itemId: li.itemId,
    }));
    if (invoiceType === INVOICE_TYPE_SALE_RETURN && sourceInvoiceId != null) {
      await validateSaleReturnAgainstSourceInvoice({
        businessId,
        partyId,
        sourceInvoiceId,
        lines: returnLinesForSource,
      });
    }
    if (invoiceType === INVOICE_TYPE_PURCHASE_RETURN && sourceInvoiceId != null) {
      await validatePurchaseReturnAgainstSourceInvoice({
        businessId,
        partyId,
        sourceInvoiceId,
        lines: returnLinesForSource,
      });
    }

    const consigneeSelection = await this.resolveConsigneeSelection(partyId, consigneeId);

    const persistedBankAccountId = await this.resolveSaleInvoiceBankAccountId(
      businessId,
      invoiceType,
      businessBankAccountId,
      { autoDefaultOnOmit: true }
    );

    const invDiscountPct = discountPercent || "0";
    const invDiscountAmt = discountAmount || "0";
    const discounted = applyInvoiceDiscountToLineTax(
      persistedLines,
      invDiscountPct,
      invDiscountAmt
    );
    const { finalSubTotal, totalCgst, totalSgst, totalIgst, totalTax } = discounted;
    const finalLines = persistedLines.map((li, i) => ({ ...li, tax: discounted.lineTaxes[i] }));
    const appliedRoundOff = roundOffAmount ?? "0";

    const totalAmount = billTotal(finalSubTotal, totalTax, appliedRoundOff);

    const isPurchaseDoc = isPurchaseDocumentInvoiceType(invoiceType);
    const vendorBillNo =
      isPurchaseDoc && originalBillNumber?.trim() ? originalBillNumber.trim() : null;
    const vendorBillDate = isPurchaseDoc && originalBillDate ? new Date(originalBillDate) : null;
    const termsDays = isPurchaseDoc ? (paymentTermsDays ?? null) : null;

    const invoice = await invoiceRepository.transaction(async (tx) => {
      const invoiceResult = await tx
        .insert(invoices)
        .values({
          business_id: businessId,
          party_id: partyId,
          party_consignee_id: consigneeSelection.partyConsigneeId,
          ...consigneeSelection.snapshot,
          invoice_number: invoiceNumber,
          invoice_date: new Date(invoiceDate),
          due_date: effectiveDueDate ? new Date(effectiveDueDate) : null,
          original_bill_number: vendorBillNo,
          original_bill_date: vendorBillDate,
          payment_terms_days: termsDays,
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
          selling_price_margin_percent: isPurchaseDocumentInvoiceType(invoiceType)
            ? effectivePurchaseMargin
            : (sellingPriceMarginPercent ?? null),
          source_invoice_id: sourceInvoiceId ?? null,
          notes: notes || null,
          created_by: createdBy,
          organization_code: business.organization_code,
          party_code: party.party_code,
          debit_credit_indicator: invoiceType.startsWith("SALE") ? "D" : "C",
          created_ip: getClientIpFromContext() ?? undefined,
          invoice_template_version_id: resolvedTemplate.templateVersionId,
          business_bank_account_id: persistedBankAccountId,
        })
        .returning();

      const inv = invoiceResult[0];

      await tx.insert(invoiceItems).values(
        finalLines.map((li) => ({
          invoice_id: inv.id,
          item_id: li.itemId,
          stock_entry_id: li.stockEntryId,
          line_description: li.lineDescription,
          line_hsn_code: li.lineHsnCode,
          line_sac_code: li.lineSacCode,
          quantity: li.quantity,
          unit_price: li.unitPrice,
          selling_price: li.sellingPrice,
          source_invoice_item_id: li.sourceInvoiceItemId,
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
   * For finalized SALE_INVOICE / PURCHASE_INVOICE: per-line cumulative return stats so the client can validate return qty before submit.
   */
  async computeReturnEligibilityBySourceLine(
    invoice: NonNullable<Awaited<ReturnType<typeof invoiceRepository.getInvoiceWithItems>>>
  ): Promise<Map<
    number,
    { quantityAlreadyReturned: string; quantityReturnableRemaining: string }
  > | null> {
    if (invoice.status !== INVOICE_STATUS_FINAL) return null;
    if (
      invoice.invoice_type !== INVOICE_TYPE_SALE_INVOICE &&
      invoice.invoice_type !== INVOICE_TYPE_PURCHASE_INVOICE
    ) {
      return null;
    }
    const lines = invoice.items ?? [];
    if (lines.length === 0) return null;
    const ids = lines.map((l) => l.id);
    const returnType =
      invoice.invoice_type === INVOICE_TYPE_SALE_INVOICE
        ? INVOICE_TYPE_SALE_RETURN
        : INVOICE_TYPE_PURCHASE_RETURN;
    const sums = await batchSumFinalReturnQuantityBySourceItemIds(ids, returnType);
    const map = new Map<
      number,
      { quantityAlreadyReturned: string; quantityReturnableRemaining: string }
    >();
    for (const line of lines) {
      const orig = toMoneyString(line.quantity);
      const already = sums.get(line.id) ?? "0.00";
      const remaining = moneySubtract(orig, already);
      map.set(line.id, {
        quantityAlreadyReturned: already,
        quantityReturnableRemaining: remaining,
      });
    }
    return map;
  }

  /**
   * Next invoice number for the create-invoice form (same FY/prefix/sequence rules as create).
   */
  async previewNextInvoiceNumber(
    businessId: number,
    opts: { financialYear?: string; invoiceDate?: string; invoiceType?: InvoiceType }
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
      financialYear = computeFinancialYear(d, fyStartMonth);
    }

    const invoiceType = opts.invoiceType ?? INVOICE_TYPE_SALE_INVOICE;
    const { prefix, sequenceStart } = resolveInvoiceNumberingFromSettings(settings, invoiceType);
    const nextNumber = await invoiceRepository.getNextInvoiceNumber(businessId, financialYear, {
      prefix,
      sequenceStart,
      invoiceType,
    });

    return { nextNumber, financialYear, invoiceType };
  }

  async getInvoicePdfMetadata(invoiceId: number, businessId: number) {
    const invoice = await this.getInvoice(invoiceId, businessId);
    const template = await resolveInvoicePdfTemplate(businessId);
    const resolvedTemplateVersionId =
      invoice.invoice_template_version_id ?? template.templateVersionId;
    const effectiveTemplate =
      invoice.invoice_template_version_id &&
      invoice.invoice_template_version_id !== template.templateVersionId
        ? await resolveInvoicePdfTemplateForVersion(invoice.invoice_template_version_id)
        : template;
    const effectiveTemplateId = effectiveTemplate.templateId;
    const effectiveTemplateVersion = effectiveTemplate.version;
    const storagePath = `invoices/${businessId}/${invoice.invoice_number}.${effectiveTemplateId}.v${effectiveTemplateVersion}.html`;

    if (invoice.storage_path && invoice.storage_path === storagePath) {
      try {
        const signedUrl = await getSignedUrl(invoice.storage_path);
        if (signedUrl) {
          return {
            invoice,
            downloadUrl: signedUrl,
            generatedAt: new Date().toISOString(),
            storageConfigured: true,
            templateId: effectiveTemplateId,
            templateVersion: effectiveTemplateVersion,
          };
        }
      } catch {
        void 0;
      }
    }

    const htmlData = await buildInvoicePdfData(invoice, businessId);
    const html = renderInvoiceHtml(htmlData, effectiveTemplate.template);
    const storedPath = await uploadFile(storagePath, Buffer.from(html, "utf-8"), "text/html");
    if (!storedPath) {
      return {
        invoice,
        downloadUrl: null,
        generatedAt: new Date().toISOString(),
        storageConfigured: false,
        templateId: effectiveTemplateId,
        templateVersion: effectiveTemplateVersion,
      };
    }

    await invoiceRepository.update(invoice.id, {
      storage_path: storedPath,
      invoice_template_version_id: resolvedTemplateVersionId,
    });

    const signedUrl = await getSignedUrl(storedPath);

    return {
      invoice,
      downloadUrl: signedUrl ?? storedPath,
      generatedAt: new Date().toISOString(),
      storageConfigured: true,
      templateId: effectiveTemplateId,
      templateVersion: effectiveTemplateVersion,
    };
  }

  async listInvoices(businessId: number, filters: IInvoiceListFilters = {}) {
    const result = await invoiceRepository.getInvoicesByBusiness(businessId, {
      status: filters.status,
      invoiceType: filters.invoiceType,
      invoiceTypesIn: filters.invoiceTypesIn,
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
      consigneeId?: number | null;
      invoiceType?: InvoiceType;
      invoiceDate?: string;
      dueDate?: string | null;
      notes?: string;
      discountAmount?: string;
      discountPercent?: string;
      roundOffAmount?: string;
      sellingPriceMarginPercent?: string;
      /** SALE_RETURN: link to original sale invoice for return quantity caps. */
      sourceInvoiceId?: number | null;
      originalBillNumber?: string | null;
      originalBillDate?: string | null;
      paymentTermsDays?: number | null;
      items?: unknown[];
      businessBankAccountId?: number | null;
    },
    userId: number,
    actorRole?: string
  ) {
    const invoice = await this.getOwnedInvoice(invoiceId, businessId);

    const effectiveTypeForUpdates = (updates.invoiceType ?? invoice.invoice_type) as InvoiceType;
    let resolvedBankAccountId: number | null | undefined = undefined;
    if (updates.businessBankAccountId !== undefined) {
      resolvedBankAccountId = await this.resolveSaleInvoiceBankAccountId(
        businessId,
        effectiveTypeForUpdates,
        updates.businessBankAccountId,
        { autoDefaultOnOmit: false }
      );
    }

    const effectiveTypeForVendor = (updates.invoiceType ?? invoice.invoice_type) as InvoiceType;
    const vendorFieldsInRequest =
      updates.originalBillNumber !== undefined ||
      updates.originalBillDate !== undefined ||
      updates.paymentTermsDays !== undefined;
    if (vendorFieldsInRequest && !isPurchaseDocumentInvoiceType(effectiveTypeForVendor)) {
      throw new ApiError(
        400,
        "originalBillNumber, originalBillDate, paymentTermsDays apply only to purchase documents",
        {
          code: ErrorCode.BAD_REQUEST,
        }
      );
    }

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

      const lineInvoiceType = (updates.invoiceType ?? invoice.invoice_type) as InvoiceType;
      const settingsRow = await findBusinessSettings(businessId);
      const defaultSellingMarginFromSettings =
        settingsRow?.default_selling_price_margin_percent != null
          ? toMoneyString(settingsRow.default_selling_price_margin_percent)
          : null;
      const effectivePurchaseMarginForLines = isPurchaseDocumentInvoiceType(lineInvoiceType)
        ? ((updates.sellingPriceMarginPercent !== undefined
            ? updates.sellingPriceMarginPercent
            : invoice.selling_price_margin_percent != null
              ? toMoneyString(invoice.selling_price_margin_percent)
              : null) ??
          defaultSellingMarginFromSettings ??
          null)
        : null;

      const parsedItems = parseInvoiceLineItemsForType(lineInvoiceType, updates.items);
      if (isPurchaseDocumentInvoiceType(lineInvoiceType)) {
        await assertPurchaseLineCatalogItems(businessId, parsedItems as InvoiceLineItemInput[]);
      }
      const persistedLines = isPurchaseDocumentInvoiceType(lineInvoiceType)
        ? buildPurchaseLineItemsFromInput(
            businessId,
            business,
            party,
            parsedItems,
            effectivePurchaseMarginForLines
          )
        : (await buildLineItemsFromStockInput(businessId, business, party, parsedItems)).map(
            saleLineToPersisted
          );

      const effectiveSourceId =
        updates.sourceInvoiceId !== undefined
          ? updates.sourceInvoiceId
          : (invoice.source_invoice_id ?? null);
      const returnLinesForSource = persistedLines.map((li) => ({
        quantity: li.quantity,
        stockEntryId: li.stockEntryId,
        sourceInvoiceItemId: li.sourceInvoiceItemId,
        itemId: li.itemId,
      }));
      if (lineInvoiceType === INVOICE_TYPE_SALE_RETURN && effectiveSourceId != null) {
        await validateSaleReturnAgainstSourceInvoice({
          businessId,
          partyId: effectivePartyId,
          sourceInvoiceId: effectiveSourceId,
          lines: returnLinesForSource,
        });
      }
      if (lineInvoiceType === INVOICE_TYPE_PURCHASE_RETURN && effectiveSourceId != null) {
        await validatePurchaseReturnAgainstSourceInvoice({
          businessId,
          partyId: effectivePartyId,
          sourceInvoiceId: effectiveSourceId,
          lines: returnLinesForSource,
        });
      }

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

      const discounted = applyInvoiceDiscountToLineTax(
        persistedLines,
        invDiscountPct,
        invDiscountAmt
      );
      const { finalSubTotal, totalCgst, totalSgst, totalIgst, totalTax } = discounted;
      const finalLines = persistedLines.map((li, i) => ({ ...li, tax: discounted.lineTaxes[i] }));
      const totalAmount = billTotal(finalSubTotal, totalTax, appliedRoundOff);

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
      if (updates.partyId !== undefined || updates.consigneeId !== undefined) {
        const targetPartyId = updates.partyId ?? invoice.party_id;
        const keepExistingForSameParty =
          updates.consigneeId === undefined && targetPartyId === invoice.party_id
            ? invoice.party_consignee_id
            : null;
        const selectedConsigneeId = updates.consigneeId ?? keepExistingForSameParty;
        const consigneeSelection = await this.resolveConsigneeSelection(
          targetPartyId,
          selectedConsigneeId
        );
        updatePayload.party_consignee_id = consigneeSelection.partyConsigneeId;
        Object.assign(updatePayload, consigneeSelection.snapshot);
      }
      if (updates.invoiceType !== undefined) {
        updatePayload.invoice_type = updates.invoiceType;
        updatePayload.debit_credit_indicator = updates.invoiceType.startsWith("SALE") ? "D" : "C";
        if (!isPurchaseDocumentInvoiceType(updates.invoiceType)) {
          updatePayload.original_bill_number = null;
          updatePayload.original_bill_date = null;
          updatePayload.payment_terms_days = null;
        }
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
      if (isPurchaseDocumentInvoiceType(lineInvoiceType)) {
        updatePayload.selling_price_margin_percent = effectivePurchaseMarginForLines;
      } else if (updates.sellingPriceMarginPercent !== undefined) {
        updatePayload.selling_price_margin_percent = updates.sellingPriceMarginPercent;
      }
      if (updates.sourceInvoiceId !== undefined) {
        updatePayload.source_invoice_id = updates.sourceInvoiceId;
      }
      if (updates.originalBillNumber !== undefined) {
        updatePayload.original_bill_number = updates.originalBillNumber?.trim() || null;
      }
      if (updates.originalBillDate !== undefined) {
        updatePayload.original_bill_date = updates.originalBillDate
          ? new Date(updates.originalBillDate)
          : null;
      }
      if (updates.paymentTermsDays !== undefined) {
        updatePayload.payment_terms_days = updates.paymentTermsDays;
      }

      if (lineInvoiceType !== INVOICE_TYPE_SALE_INVOICE) {
        updatePayload.business_bank_account_id = null;
      } else if (resolvedBankAccountId !== undefined) {
        updatePayload.business_bank_account_id = resolvedBankAccountId;
      }

      const createdIp = getClientIpFromContext() ?? undefined;
      await invoiceRepository.transaction(async (tx) => {
        await this.lockDraft(tx, invoiceId, businessId);
        await tx.delete(invoiceItems).where(eq(invoiceItems.invoice_id, invoiceId));
        await tx.insert(invoiceItems).values(
          finalLines.map((li) => ({
            invoice_id: invoiceId,
            item_id: li.itemId,
            stock_entry_id: li.stockEntryId,
            line_description: li.lineDescription,
            line_hsn_code: li.lineHsnCode,
            line_sac_code: li.lineSacCode,
            quantity: li.quantity,
            unit_price: li.unitPrice,
            selling_price: li.sellingPrice,
            source_invoice_item_id: li.sourceInvoiceItemId,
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
    let updateLineTaxes: ((tx: DrizzleTx) => Promise<void>) | undefined;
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
    if (updates.sellingPriceMarginPercent !== undefined) {
      updateData.selling_price_margin_percent = updates.sellingPriceMarginPercent;
    }
    if (updates.sourceInvoiceId !== undefined) {
      updateData.source_invoice_id = updates.sourceInvoiceId;
    }
    if (updates.originalBillNumber !== undefined) {
      updateData.original_bill_number = updates.originalBillNumber?.trim() || null;
    }
    if (updates.originalBillDate !== undefined) {
      updateData.original_bill_date = updates.originalBillDate
        ? new Date(updates.originalBillDate)
        : null;
    }
    if (updates.paymentTermsDays !== undefined) {
      updateData.payment_terms_days = updates.paymentTermsDays;
    }

    if (updates.partyId !== undefined) {
      const party = await partyRepository.findById(updates.partyId);
      if (!party || party.business_id !== businessId) {
        throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
      }
      updateData.party_code = party.party_code;
    }
    if (updates.partyId !== undefined || updates.consigneeId !== undefined) {
      const targetPartyId = updates.partyId ?? invoice.party_id;
      const keepExistingForSameParty =
        updates.consigneeId === undefined && targetPartyId === invoice.party_id
          ? invoice.party_consignee_id
          : null;
      const selectedConsigneeId = updates.consigneeId ?? keepExistingForSameParty;
      const consigneeSelection = await this.resolveConsigneeSelection(
        targetPartyId,
        selectedConsigneeId
      );
      updateData.party_consignee_id = consigneeSelection.partyConsigneeId;
      Object.assign(updateData, consigneeSelection.snapshot);
    }

    if (updates.invoiceType !== undefined) {
      updateData.debit_credit_indicator = updates.invoiceType.startsWith("SALE") ? "D" : "C";
      if (!isPurchaseDocumentInvoiceType(updates.invoiceType)) {
        updateData.original_bill_number = null;
        updateData.original_bill_date = null;
        updateData.payment_terms_days = null;
      }
    }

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

        const itemIds = Array.from(
          new Set(
            invoiceDetail.items.map((row) => row.item_id).filter((id): id is number => id != null)
          )
        );
        const itemRows = itemIds.length
          ? await db
              .select({
                id: items.id,
                is_taxable: items.is_taxable,
                cgst_rate: items.cgst_rate,
                sgst_rate: items.sgst_rate,
                igst_rate: items.igst_rate,
              })
              .from(items)
              .where(and(eq(items.business_id, businessId), inArray(items.id, itemIds)))
          : [];
        const itemMap = new Map(itemRows.map((row) => [row.id, row]));

        // Undiscounted per-line tax: re-derived from item masters when the party (and so the GST
        // place of supply) changes, otherwise from the rates already stored on each line.
        const baseLines = invoiceDetail.items.map((line) => {
          const lineTotal = toMoneyString(line.line_total);
          let tax;
          if (updates.partyId !== undefined) {
            const itemMaster = line.item_id != null ? itemMap.get(line.item_id) : undefined;
            if (line.item_id != null && !itemMaster) {
              throw new ApiError(404, `Item ${line.item_id} not found`, {
                code: ErrorCode.NOT_FOUND,
              });
            }
            tax = calculateInvoiceLineTax(
              lineTotal,
              { state: business.state },
              { state: party.state },
              itemMaster
                ? {
                    is_taxable: itemMaster.is_taxable,
                    cgst_rate: itemMaster.cgst_rate,
                    sgst_rate: itemMaster.sgst_rate,
                    igst_rate: itemMaster.igst_rate,
                  }
                : {
                    is_taxable: true,
                    cgst_rate: line.cgst_rate,
                    sgst_rate: line.sgst_rate,
                    igst_rate: line.igst_rate,
                  }
            );
          } else {
            const cgstRate = toMoneyString(line.cgst_rate);
            const sgstRate = toMoneyString(line.sgst_rate);
            const igstRate = toMoneyString(line.igst_rate);
            tax = {
              cgstRate,
              sgstRate,
              igstRate,
              cgstAmount: moneyPercent(lineTotal, cgstRate),
              sgstAmount: moneyPercent(lineTotal, sgstRate),
              igstAmount: moneyPercent(lineTotal, igstRate),
            };
          }
          return { lineTotal, tax };
        });

        const newDiscountPercent = updates.discountPercent ?? invoice.discount_percent ?? "0";
        const newDiscountAmount = updates.discountAmount ?? invoice.discount_amount ?? "0";
        const roundOff = updates.roundOffAmount ?? invoice.round_off_amount ?? "0";

        const discounted = applyInvoiceDiscountToLineTax(
          baseLines,
          newDiscountPercent,
          newDiscountAmount
        );
        const { finalSubTotal, totalCgst, totalSgst, totalIgst, totalTax } = discounted;
        const totalAmount = billTotal(finalSubTotal, totalTax, roundOff);

        // Keep line rows in step with the header so line tax always sums to the invoice tax.
        updateLineTaxes = async (tx) => {
          for (const [i, line] of invoiceDetail.items.entries()) {
            const tax = discounted.lineTaxes[i];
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
        };

        updateData.sub_total = finalSubTotal;
        updateData.cgst_amount = totalCgst;
        updateData.sgst_amount = totalSgst;
        updateData.igst_amount = totalIgst;
        updateData.total_tax = totalTax;
        updateData.total_amount = totalAmount;
      }
    }

    if (
      updates.sourceInvoiceId !== undefined &&
      updates.items === undefined &&
      ((updates.invoiceType ?? invoice.invoice_type) === INVOICE_TYPE_SALE_RETURN ||
        (updates.invoiceType ?? invoice.invoice_type) === INVOICE_TYPE_PURCHASE_RETURN)
    ) {
      const detail = await invoiceRepository.getInvoiceWithItems(invoiceId);
      const sid = updates.sourceInvoiceId ?? detail?.source_invoice_id ?? null;
      if (detail && sid != null && detail.items?.length) {
        const lines = detail.items.map((r) => ({
          quantity: toMoneyString(r.quantity),
          stockEntryId: r.stock_entry_id,
          sourceInvoiceItemId: r.source_invoice_item_id,
          itemId: r.item_id,
        }));
        const t = updates.invoiceType ?? invoice.invoice_type;
        if (t === INVOICE_TYPE_SALE_RETURN) {
          await validateSaleReturnAgainstSourceInvoice({
            businessId,
            partyId: detail.party_id,
            sourceInvoiceId: sid,
            lines,
          });
        } else if (t === INVOICE_TYPE_PURCHASE_RETURN) {
          await validatePurchaseReturnAgainstSourceInvoice({
            businessId,
            partyId: detail.party_id,
            sourceInvoiceId: sid,
            lines,
          });
        }
      }
    }

    const effectiveTypeAfterPatch = (updates.invoiceType ?? invoice.invoice_type) as InvoiceType;
    if (effectiveTypeAfterPatch !== INVOICE_TYPE_SALE_INVOICE) {
      updateData.business_bank_account_id = null;
    } else if (resolvedBankAccountId !== undefined) {
      updateData.business_bank_account_id = resolvedBankAccountId;
    }

    const result = await invoiceRepository.transaction(async (tx) => {
      await this.lockDraft(tx, invoiceId, businessId);
      await updateLineTaxes?.(tx);
      return invoiceRepository.update(invoiceId, updateData, tx);
    });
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

    if (invoice.status === "FINAL") {
      return invoice;
    }

    if (invoice.status !== "DRAFT") {
      throw new ApiError(409, "Only draft invoices can be finalized", {
        code: ErrorCode.CONFLICT,
      });
    }

    if (invoice.invoice_type === INVOICE_TYPE_SALE_RETURN) {
      const posted = await invoiceRepository.transaction(async (tx) => {
        const invoice = await this.lockDraftToFinalize(tx, invoiceId, businessId);
        if (!invoice) return false;

        const invoiceItemRows: InvoiceItemRow[] = await tx
          .select()
          .from(invoiceItems)
          .where(eq(invoiceItems.invoice_id, invoiceId));

        if (invoice.source_invoice_id != null) {
          await validateSaleReturnAgainstSourceInvoice({
            businessId,
            partyId: invoice.party_id,
            sourceInvoiceId: invoice.source_invoice_id,
            tx,
            subTotal: toMoneyString(invoice.sub_total),
            lines: invoiceItemRows.map((r) => ({
              quantity: toMoneyString(r.quantity),
              stockEntryId: r.stock_entry_id,
              sourceInvoiceItemId: r.source_invoice_item_id,
              itemId: r.item_id,
            })),
          });
        }

        const itemIds = [
          ...new Set(
            invoiceItemRows.map((r) => r.item_id).filter((id): id is number => id != null)
          ),
        ];
        const itemRows =
          itemIds.length > 0
            ? await tx
                .select({ id: items.id, type: items.type })
                .from(items)
                .where(and(eq(items.business_id, businessId), inArray(items.id, itemIds)))
            : [];
        const itemMap = new Map(itemRows.map((r) => [r.id, r]));

        await tx
          .update(invoices)
          .set({
            status: "FINAL",
            finalized_at: new Date(),
            updated_at: new Date(),
            updated_ip: getClientIpFromContext() ?? undefined,
          })
          .where(eq(invoices.id, invoiceId));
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
        for (const row of invoiceItemRows) {
          if (row.item_id == null) continue;
          const master = itemMap.get(row.item_id);
          if (!master || master.type !== "STOCK") continue;
          if (row.stock_entry_id == null) {
            throw new ApiError(
              400,
              "Sale return lines for inventory items must include stockEntryId (the batch being credited)",
              {
                code: ErrorCode.BAD_REQUEST,
                details: { invoiceItemId: row.id, itemId: row.item_id },
              }
            );
          }
          await tx.insert(stockLedger).values({
            business_id: businessId,
            item_id: row.item_id,
            movement_type: "RETURN",
            quantity: row.quantity,
            reference_id: row.stock_entry_id,
            reference_type: "STOCK_ENTRY",
            created_by: userId,
            notes: `Sale return ${invoice.invoice_number}`,
          });
        }
        return true;
      });
      if (!posted) return this.getOwnedInvoice(invoiceId, businessId);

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

    if (invoice.invoice_type === INVOICE_TYPE_PURCHASE_RETURN) {
      const prTx = await invoiceRepository.transaction(async (tx) => {
        const invoice = await this.lockDraftToFinalize(tx, invoiceId, businessId);
        if (!invoice) return null;

        const prItemRows: InvoiceItemRow[] = await tx
          .select()
          .from(invoiceItems)
          .where(eq(invoiceItems.invoice_id, invoiceId));

        if (invoice.source_invoice_id != null) {
          await validatePurchaseReturnAgainstSourceInvoice({
            businessId,
            partyId: invoice.party_id,
            sourceInvoiceId: invoice.source_invoice_id,
            tx,
            subTotal: toMoneyString(invoice.sub_total),
            lines: prItemRows.map((r) => ({
              quantity: toMoneyString(r.quantity),
              stockEntryId: r.stock_entry_id,
              sourceInvoiceItemId: r.source_invoice_item_id,
              itemId: r.item_id,
            })),
          });
        }

        const catalogIds = [
          ...new Set(prItemRows.map((r) => r.item_id).filter((id): id is number => id != null)),
        ];
        const catalogRows = catalogIds.length
          ? await tx
              .select({ id: items.id, type: items.type })
              .from(items)
              .where(and(eq(items.business_id, businessId), inArray(items.id, catalogIds)))
          : [];
        const typeByItemId = new Map(catalogRows.map((r) => [r.id, r.type]));

        const stockRequirements = new Map<number, { required: string; itemId: number }>();
        for (const row of prItemRows) {
          if (row.item_id == null) continue;
          const itype = typeByItemId.get(row.item_id);
          if (itype !== "STOCK") continue;
          if (row.stock_entry_id == null) {
            throw new ApiError(
              400,
              "Purchase return lines for inventory items must include stockEntryId (the batch being returned)",
              {
                code: ErrorCode.BAD_REQUEST,
                details: { invoiceItemId: row.id, itemId: row.item_id },
              }
            );
          }
          const existing = stockRequirements.get(row.stock_entry_id);
          stockRequirements.set(row.stock_entry_id, {
            itemId: row.item_id,
            required: moneyAdd(existing?.required ?? "0.00", toMoneyString(row.quantity)),
          });
        }

        const requiredStockEntryIds = [...stockRequirements.keys()];
        const availableByEntry = new Map<number, string>();
        if (requiredStockEntryIds.length > 0) {
          await this.lockStockEntries(tx, businessId, requiredStockEntryIds);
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
            throw new ApiError(409, "Insufficient stock in batch to finalize purchase return", {
              code: ErrorCode.CONFLICT,
              itemId: requirement.itemId,
              stockEntryId,
              required: requirement.required,
              available,
            });
          }
        }

        await tx.execute(
          sql`SELECT ${parties.id} FROM ${parties} WHERE ${parties.id} = ${invoice.party_id} AND ${parties.business_id} = ${businessId} FOR UPDATE`
        );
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

        await tx
          .update(invoices)
          .set({
            status: "FINAL",
            finalized_at: new Date(),
            updated_at: new Date(),
            updated_ip: getClientIpFromContext() ?? undefined,
          })
          .where(eq(invoices.id, invoiceId));

        const stockItemIds: number[] = [];
        for (const row of prItemRows) {
          if (row.item_id == null) continue;
          const itype = typeByItemId.get(row.item_id);
          if (itype !== "STOCK") continue;
          if (row.stock_entry_id == null) continue;

          await tx.insert(stockLedger).values({
            business_id: businessId,
            item_id: row.item_id,
            movement_type: "PURCHASE_RETURN",
            quantity: moneyNegate(toMoneyString(row.quantity)),
            reference_id: row.stock_entry_id,
            reference_type: "STOCK_ENTRY",
            created_by: userId,
            notes: `Purchase return ${invoice.invoice_number}`,
          });
          stockItemIds.push(row.item_id);
        }

        return { stockItemIds: [...new Set(stockItemIds)] };
      });
      if (!prTx) return this.getOwnedInvoice(invoiceId, businessId);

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

      await Promise.all(
        [...new Set(prTx.stockItemIds)].map((itemId) => checkLowStockAlert(businessId, itemId))
      );

      return finalized;
    }

    if (invoice.invoice_type === INVOICE_TYPE_PURCHASE_INVOICE) {
      const purchaseDate =
        invoice.invoice_date instanceof Date
          ? invoice.invoice_date.toISOString().slice(0, 10)
          : String(invoice.invoice_date).slice(0, 10);
      const createdIp = getClientIpFromContext() ?? undefined;

      const purchaseFinalize = await invoiceRepository.transaction(async (tx) => {
        const invoice = await this.lockDraftToFinalize(tx, invoiceId, businessId);
        if (!invoice) return null;

        const rows: InvoiceItemRow[] = await tx
          .select()
          .from(invoiceItems)
          .where(eq(invoiceItems.invoice_id, invoiceId));

        const catalogIds = [
          ...new Set(rows.map((r) => r.item_id).filter((id): id is number => id != null)),
        ];
        const catalogRows = catalogIds.length
          ? await tx
              .select({ id: items.id, type: items.type })
              .from(items)
              .where(and(eq(items.business_id, businessId), inArray(items.id, catalogIds)))
          : [];
        const typeByItemId = new Map(catalogRows.map((r) => [r.id, r.type]));
        const stockItemIds: number[] = [];

        for (const row of rows) {
          if (row.item_id == null) continue;
          const itype = typeByItemId.get(row.item_id);
          if (!itype) {
            throw new ApiError(404, `Item ${row.item_id} not found`, {
              code: ErrorCode.NOT_FOUND,
            });
          }
          if (itype !== "STOCK" && itype !== "SERVICE") continue;

          let qty = toMoneyString(row.quantity);
          if (itype === "SERVICE") {
            if (moneyCompare(qty, "1") !== 0) {
              throw new ApiError(
                400,
                "SERVICE catalog lines on purchase invoices must have quantity 1",
                {
                  code: ErrorCode.BAD_REQUEST,
                  details: { invoiceItemId: row.id },
                }
              );
            }
            qty = "1";
          }

          const sellingForBatch =
            row.selling_price != null && String(row.selling_price).trim() !== ""
              ? toMoneyString(row.selling_price)
              : null;

          const entry = await stockEntryRepository.createStockEntry(
            {
              businessId,
              itemId: row.item_id,
              purchaseDate,
              quantity: qty,
              sellingPrice: sellingForBatch ?? undefined,
              purchasePrice: toMoneyString(row.unit_price),
              supplierId: invoice.party_id,
              createdBy: userId,
              createdIp,
              entrySource: "PURCHASE_INVOICE",
            },
            tx,
            { skipLedger: itype === "SERVICE" }
          );

          await tx
            .update(invoiceItems)
            .set({ stock_entry_id: entry.id })
            .where(eq(invoiceItems.id, row.id));

          if (itype === "STOCK") stockItemIds.push(row.item_id);
        }

        await tx.execute(
          sql`SELECT ${parties.id} FROM ${parties} WHERE ${parties.id} = ${invoice.party_id} AND ${parties.business_id} = ${businessId} FOR UPDATE`
        );
        const existingPaid = toMoneyString(invoice.paid_amount);
        /** Supplier prepay / favourable opening is on the party ledger; do not auto-apply to paid_amount on finalize — record PARTY_PAYMENT outbound against the bill instead. */
        const appliedFromAdvance = "0.00";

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

        const newPaidAmount = moneyAdd(existingPaid, appliedFromAdvance);
        await tx
          .update(invoices)
          .set({
            status: "FINAL",
            finalized_at: new Date(),
            updated_at: new Date(),
            updated_ip: createdIp,
            paid_amount: newPaidAmount,
          })
          .where(eq(invoices.id, invoiceId));

        return { appliedFromAdvance, stockItemIds: [...new Set(stockItemIds)] };
      });
      if (!purchaseFinalize) return this.getOwnedInvoice(invoiceId, businessId);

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
          paidFromAdvanceAmount: purchaseFinalize.appliedFromAdvance,
        },
        actorRole
      );

      await Promise.all(
        purchaseFinalize.stockItemIds.map((itemId) => checkLowStockAlert(businessId, itemId))
      );

      return finalized;
    }

    const txResult = await invoiceRepository.transaction(async (tx) => {
      const invoice = await this.lockDraftToFinalize(tx, invoiceId, businessId);
      if (!invoice) return null;

      const invoiceItemRows: InvoiceItemRow[] = await tx
        .select()
        .from(invoiceItems)
        .where(eq(invoiceItems.invoice_id, invoiceId));

      const itemIds: number[] = Array.from(
        new Set(invoiceItemRows.map((row) => row.item_id).filter((id): id is number => id != null))
      );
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
        if (row.item_id == null) {
          throw new ApiError(400, "Sale invoice lines must be linked to an item (stock entry).", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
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

      const requiredStockEntryIds = [...stockRequirements.keys()];
      const availableByEntry = new Map<number, string>();
      if (requiredStockEntryIds.length > 0) {
        await this.lockStockEntries(tx, businessId, requiredStockEntryIds);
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

      await tx.execute(
        sql`SELECT ${parties.id} FROM ${parties} WHERE ${parties.id} = ${invoice.party_id} AND ${parties.business_id} = ${businessId} FOR UPDATE`
      );
      const existingPaid = toMoneyString(invoice.paid_amount);
      /** Party advance is represented by receipts; do not auto-apply to paid_amount on finalize. */
      const appliedFromAdvance = "0.00";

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

      const newPaidAmount = moneyAdd(existingPaid, appliedFromAdvance);
      const result = await tx
        .update(invoices)
        .set({
          status: "FINAL",
          finalized_at: new Date(),
          updated_at: new Date(),
          updated_ip: getClientIpFromContext() ?? undefined,
          paid_amount: newPaidAmount,
          ...(moneyCompare(appliedFromAdvance, "0") > 0 ? { storage_path: null } : {}),
        })
        .where(eq(invoices.id, invoiceId))
        .returning();

      const stockItemIds: number[] = [];
      for (const row of invoiceItemRows) {
        if (row.item_id == null) continue;
        const master = itemMap.get(row.item_id);
        if (!master || master.type !== "STOCK") continue;
        const stockEntryId = row.stock_entry_id;
        if (stockEntryId == null) {
          throw new ApiError(400, "Stock entry is required for STOCK invoice lines", {
            code: ErrorCode.BAD_REQUEST,
            itemId: row.item_id,
          });
        }

        await tx.insert(stockLedger).values({
          business_id: businessId,
          item_id: row.item_id,
          movement_type: "SALE",
          quantity: moneyNegate(row.quantity),
          reference_id: stockEntryId,
          reference_type: "STOCK_ENTRY",
          notes: `Sale invoice ${invoice.invoice_number}`,
        });
        stockItemIds.push(row.item_id);
      }

      return {
        invoice: result[0],
        stockItemIds: [...new Set(stockItemIds)],
        appliedFromAdvance,
      };
    });

    if (!txResult) return this.getOwnedInvoice(invoiceId, businessId);

    const finalized = txResult.invoice;
    if (!finalized)
      throw new ApiError(500, "Finalize did not return invoice", { code: ErrorCode.BAD_REQUEST });

    await auditService.logAction(
      businessId,
      userId,
      "FINALIZE",
      "INVOICE",
      invoiceId,
      {
        invoiceNumber: invoice.invoice_number,
        totalAmount: invoice.total_amount,
        paidFromAdvanceAmount: txResult.appliedFromAdvance,
      },
      actorRole
    );

    await Promise.all(
      [...new Set(txResult.stockItemIds)].map((itemId) => checkLowStockAlert(businessId, itemId))
    );

    return finalized;
  }

  async cancelInvoice(
    invoiceId: number,
    businessId: number,
    reason: string,
    userId: number,
    actorRole?: string
  ) {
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

    const cancelled = await invoiceRepository.transaction(async (tx) => {
      await this.lockDraft(tx, invoiceId, businessId);
      return invoiceRepository.deleteInvoice(invoiceId, reason, tx);
    });
    if (!cancelled) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(
      businessId,
      userId,
      "CANCEL",
      "INVOICE",
      invoiceId,
      {
        invoiceNumber: invoice.invoice_number,
        cancellationReason: reason,
      },
      actorRole
    );

    return cancelled;
  }
}

export const invoiceService = new InvoiceService();

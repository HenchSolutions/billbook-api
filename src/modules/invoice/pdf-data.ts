import { and, eq, inArray } from "drizzle-orm";
import { ApiError, ErrorCode, INVOICE_TYPE_SALE_INVOICE } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { invoices, items } from "../../db/schema/index.js";
import type { InvoiceItemRow } from "../../types/invoice-processing.types.js";
import { extractWebsiteFromExtraDetails } from "../../utils/extract-business-website.js";
import {
  moneyAdd,
  moneyIsZero,
  moneyPercent,
  moneySubtract,
  moneySum,
  toMoneyString,
} from "../../utils/money.js";
import { resolveAssetUrlForHtml } from "../../utils/storage.js";
import { businessRepository } from "../business/repository.js";
import { partyRepository } from "../parties/repository.js";
import { invoiceRepository } from "./repository.js";
import { allocateInvoiceDiscount, buildRateLabel } from "./tax.js";

type InvoiceWithItems = NonNullable<
  Awaited<ReturnType<typeof invoiceRepository.getInvoiceWithItems>>
>;

export async function buildInvoicePdfData(invoice: InvoiceWithItems, businessId: number) {
  const business = await businessRepository.findById(businessId);
  if (!business) {
    throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
  }

  const party = await partyRepository.findById(invoice.party_id);
  if (!party || party.business_id !== businessId) {
    throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
  }

  const itemRows: InvoiceItemRow[] = invoice.items || [];
  const itemIds: number[] = Array.from(
    new Set(itemRows.map((row) => row.item_id).filter((id): id is number => id != null))
  );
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
  const itemMap = new Map<number, { name: string; hsnCode: string | null; sacCode: string | null }>(
    itemMasterRows.map((row) => [
      row.id,
      { name: row.name, hsnCode: row.hsnCode, sacCode: row.sacCode },
    ])
  );

  // With an invoice-level discount, stored line tax is on the discounted value — show that value
  // per line so each row reads taxable × rate = tax (the summary reconciles gross → net below).
  const taxableValues = allocateInvoiceDiscount(
    itemRows.map((r) => toMoneyString(r.line_total)),
    invoice.discount_percent,
    invoice.discount_amount
  );

  const itemsForPdf = itemRows.map((row, index) => {
    const cgst = toMoneyString(row.cgst_amount);
    const sgst = toMoneyString(row.sgst_amount);
    const igst = toMoneyString(row.igst_amount);
    const taxAmount = moneyAdd(moneyAdd(cgst, sgst), igst);
    /** Stored `line_total` is the pre-GST base after line discount; this also nets off the invoice discount. */
    const taxableBase = taxableValues[index];
    const lineAmountInclTax = moneyAdd(taxableBase, taxAmount);
    const master = row.item_id != null ? itemMap.get(row.item_id) : undefined;
    const discountPercent = row.discount_percent ?? "0";
    const discountAmount = toMoneyString(row.discount_amount ?? "0");
    const batchLabel = row.stock_entry_id != null ? `Batch #${row.stock_entry_id}` : undefined;
    const desc = row.line_description?.trim();
    return {
      name: desc || master?.name || (row.item_id != null ? `Item ${row.item_id}` : "Line item"),
      batchLabel: batchLabel ?? null,
      hsnCode: row.line_hsn_code ?? master?.hsnCode ?? null,
      sacCode: row.line_sac_code ?? master?.sacCode ?? null,
      quantity: row.quantity,
      unitPrice: row.unit_price,
      discountPercent,
      discountAmount,
      taxableAmount: taxableBase,
      taxAmount,
      lineTotal: lineAmountInclTax,
    };
  });

  const lineItemsTaxableSum = moneySum(itemRows.map((r) => toMoneyString(r.line_total)));
  const invDiscPct = toMoneyString(invoice.discount_percent ?? "0");
  const invDiscAmt = toMoneyString(invoice.discount_amount ?? "0");
  const invoiceDiscountPercentAmount = moneyPercent(lineItemsTaxableSum, invDiscPct);
  const hasInvoiceLevelDiscount = !moneyIsZero(invDiscPct) || !moneyIsZero(invDiscAmt);

  const balanceDue = moneySubtract(
    toMoneyString(invoice.total_amount),
    toMoneyString(invoice.paid_amount)
  );
  const isPaid = moneyIsZero(balanceDue);
  const isSale = invoice.invoice_type.startsWith("SALE");

  let paymentBankDetails = null;
  if (invoice.invoice_type === INVOICE_TYPE_SALE_INVOICE) {
    const acc = invoice.businessBankAccount;
    if (acc) {
      paymentBankDetails = {
        label: acc.label,
        accountHolderName: acc.account_holder_name,
        bankAccountNumber: acc.bank_account_number,
        bankName: acc.bank_name,
        branchName: acc.branch_name,
        ifscCode: acc.ifsc_code,
        bankCity: acc.bank_city,
        bankState: acc.bank_state,
      };
    }
  }

  const cgstRateLabel = buildRateLabel(itemRows.map((i) => i.cgst_rate));
  const sgstRateLabel = buildRateLabel(itemRows.map((i) => i.sgst_rate));
  const igstRateLabel = buildRateLabel(itemRows.map((i) => i.igst_rate));

  const hasShippingSnapshot =
    (invoice.consignee_name?.trim() ?? "") !== "" ||
    (invoice.consignee_phone?.trim() ?? "") !== "" ||
    (invoice.consignee_email?.trim() ?? "") !== "" ||
    (invoice.consignee_address?.trim() ?? "") !== "" ||
    (invoice.consignee_city?.trim() ?? "") !== "" ||
    (invoice.consignee_state?.trim() ?? "") !== "" ||
    (invoice.consignee_postal_code?.trim() ?? "") !== "";

  const [sourceInvoice, logoUrl, signatureUrl] = await Promise.all([
    invoice.source_invoice_id
      ? db.query.invoices.findFirst({
          where: and(
            eq(invoices.id, invoice.source_invoice_id),
            eq(invoices.business_id, businessId)
          ),
          columns: { invoice_number: true, invoice_date: true },
        })
      : null,
    resolveAssetUrlForHtml(business.logo_url),
    resolveAssetUrlForHtml(business.signature_url),
  ]);

  return {
    invoiceNumber: invoice.invoice_number,
    invoiceDate: invoice.invoice_date,
    dueDate: invoice.due_date,
    originalBillNumber: invoice.original_bill_number ?? null,
    originalBillDate: invoice.original_bill_date ?? null,
    paymentTermsDays: invoice.payment_terms_days ?? null,
    sourceInvoice: sourceInvoice
      ? { number: sourceInvoice.invoice_number, date: sourceInvoice.invoice_date }
      : null,
    invoiceType: invoice.invoice_type ?? undefined,
    roundOffAmount: invoice.round_off_amount ?? undefined,
    business: {
      name: business.name,
      website: extractWebsiteFromExtraDetails(business.extra_details),
      gstin: business.gstin,
      email: business.email,
      phone: business.phone,
      street: business.street,
      area: business.area,
      city: business.city,
      state: business.state,
      pincode: business.pincode,
      country: business.country,
      signatureUrl,
      logoUrl,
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
    shippingParty: hasShippingSnapshot
      ? {
          name: invoice.consignee_name ?? party.name,
          gstin: party.gstin,
          email: invoice.consignee_email ?? party.email,
          phone: invoice.consignee_phone ?? party.phone,
          address: invoice.consignee_address ?? party.address,
          city: invoice.consignee_city ?? party.city,
          state: invoice.consignee_state ?? party.state,
          postalCode: invoice.consignee_postal_code ?? party.postal_code,
        }
      : null,
    partyCardTitle: isSale ? "Customer (Ship To)" : "Vendor (Purchase From)",
    items: itemsForPdf,
    lineItemsTaxableSum,
    invoiceDiscountPercentAmount,
    hasInvoiceLevelDiscount,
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
    paymentBankDetails,
  };
}

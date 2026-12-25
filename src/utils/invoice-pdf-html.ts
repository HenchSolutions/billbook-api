import Handlebars from "handlebars";
import {
  DEFAULT_INVOICE_CSS_TEMPLATE,
  DEFAULT_INVOICE_HTML_TEMPLATE,
} from "../templates/pdf/invoice/index.js";
import type { InvoicePdfData } from "../types/invoice-pdf.types.js";
import { buildFormattedAddress } from "./format-address.js";
import { moneyIsZero, toMoneyString } from "./money.js";

const DEFAULT_CURRENCY_SYMBOL = "\u20B9";

Handlebars.registerHelper("inc", (value: unknown) => Number(value) + 1);

/** Subexpression helper: `{{#each (splitLines notes)}}` — one line per note row. */
Handlebars.registerHelper("splitLines", (value: unknown) => {
  const s = String(value ?? "");
  if (!s.trim()) return [];
  return s.replace(/\r\n/g, "\n").split("\n");
});

export interface InvoiceHtmlTemplateDefinition {
  html: string;
  css: string;
}

function formatAmount(value: string | null | undefined): string {
  const raw = (value ?? "0").toString();
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  try {
    return new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
  } catch {
    return n.toFixed(2);
  }
}

function formatMoney(value: string | null | undefined): string {
  return `${DEFAULT_CURRENCY_SYMBOL}${formatAmount(value)}`;
}

function formatDate(value?: Date | null): string {
  if (!value) return "-";
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  return `${value.getDate()} ${months[value.getMonth()]} ${value.getFullYear()}`;
}

function formatAddress(
  address?: string | null,
  city?: string | null,
  state?: string | null,
  postalCode?: string | null
): string {
  const parts = [address, city, state, postalCode].filter(Boolean);
  return parts.length ? parts.join(", ") : "-";
}

function normalizeTaxRate(rate: string | null | undefined): { value: string; suffix: string } {
  const raw = String(rate ?? "0").trim();
  if (raw === "") return { value: "0.00", suffix: "%" };
  const withoutPercent = raw.replace(/%+$/g, "").trim();
  if (withoutPercent.toLowerCase() === "varies") return { value: "Varies", suffix: "" };
  return { value: withoutPercent || "0.00", suffix: "%" };
}

const INVOICE_TYPE_LABELS: Record<string, string> = {
  SALE_INVOICE: "Invoice",
  SALE_RETURN: "Credit Note",
  PURCHASE_INVOICE: "Purchase Invoice",
  PURCHASE_RETURN: "Purchase Return",
};

function getInvoiceDocumentTitle(data: InvoicePdfData): string {
  // GST rules name a registered seller's taxed sale bill "Tax Invoice".
  if (
    data.invoiceType === "SALE_INVOICE" &&
    data.business.gstin &&
    !moneyIsZero(toMoneyString(data.totalTax ?? "0"))
  ) {
    return "Tax Invoice";
  }
  return INVOICE_TYPE_LABELS[data.invoiceType ?? ""] ?? "Invoice";
}

function escapeHtmlForInvoiceNotes(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Safe HTML for default template: escaped text with newlines as `<br />`. */
function formatInvoiceNotesHtml(notes: string | null | undefined): string {
  const t = (notes ?? "").trim();
  if (!t) return "";
  return escapeHtmlForInvoiceNotes(t).replace(/\r\n/g, "\n").replace(/\n/g, "<br />\n");
}

function buildTemplatePayload(data: InvoicePdfData, css: string) {
  const isPurchaseDoc =
    data.invoiceType === "PURCHASE_INVOICE" || data.invoiceType === "PURCHASE_RETURN";
  const partyContact = [data.party.phone, data.party.email].filter(Boolean).join(" • ") || "-";
  const businessContact =
    [data.business.phone, data.business.email].filter(Boolean).join(" • ") || "-";
  const shipping = data.shippingParty ?? data.party;
  const shippingContact = [shipping.phone, shipping.email].filter(Boolean).join(" • ") || "-";
  const roundOffAmount = data.roundOffAmount ?? "0";
  const cgstRate = normalizeTaxRate(data.taxSummary?.cgst.rate);
  const sgstRate = normalizeTaxRate(data.taxSummary?.sgst.rate);
  const igstRate = normalizeTaxRate(data.taxSummary?.igst.rate);

  const website = (data.business.website ?? "").trim();
  const formattedBusinessAddress = buildFormattedAddress(data.business) || "-";
  const logoUrl = (data.business.logoUrl ?? "").trim();
  const signatureUrl = (data.business.signatureUrl ?? "").trim();
  const businessCard = {
    name: data.business.name,
    website,
    gstinOrDash: data.business.gstin ?? "-",
    contactOrDash: businessContact,
    addressOrDash: formattedBusinessAddress,
    logoUrl: logoUrl || null,
    signatureUrl: signatureUrl || null,
    showAddressInHeader: formattedBusinessAddress !== "-",
  };
  const partyCard = {
    name: data.party.name,
    gstinOrDash: data.party.gstin ?? "-",
    contactOrDash: partyContact,
    addressOrDash: formatAddress(
      data.party.address,
      data.party.city,
      data.party.state,
      data.party.postalCode
    ),
  };

  return {
    // SafeString: values are HTML-escaped by default, but CSS and prepared notes must print as they are.
    styles: new Handlebars.SafeString(css),
    // Backward compatibility for templates that reference {{css}} instead of {{{styles}}}.
    css: new Handlebars.SafeString(css),
    documentTitle: getInvoiceDocumentTitle(data),
    invoiceTypeLabel: data.invoiceType ?? "INVOICE",
    invoiceNumber: data.invoiceNumber,
    invoiceDate: formatDate(data.invoiceDate),
    dueDate: formatDate(data.dueDate),
    isPaid: Boolean(data.isPaid),
    isPurchaseDoc,
    isReturnDoc: data.invoiceType === "SALE_RETURN" || data.invoiceType === "PURCHASE_RETURN",
    sourceInvoice: data.sourceInvoice
      ? { number: data.sourceInvoice.number, date: formatDate(data.sourceInvoice.date) }
      : null,
    business: businessCard,
    party: partyCard,
    fromCard: isPurchaseDoc
      ? { title: "Bill From", ...partyCard }
      : { title: "Bill From", ...businessCard },
    toCard: isPurchaseDoc
      ? { title: "Bill To", ...businessCard }
      : { title: "Bill To", ...partyCard },
    shipping: {
      name: shipping.name || "-",
      gstinOrDash: shipping.gstin ?? "-",
      contactOrDash: shippingContact,
      addressOrDash: formatAddress(
        shipping.address,
        shipping.city,
        shipping.state,
        shipping.postalCode
      ),
    },
    showShipping: !isPurchaseDoc,
    showPurchaseMeta: isPurchaseDoc,
    purchaseMeta: {
      originalBillNumber: (data.originalBillNumber ?? "").trim() || "-",
      originalBillDate: formatDate(data.originalBillDate),
      paymentTermsDays:
        data.paymentTermsDays != null && Number.isFinite(data.paymentTermsDays)
          ? String(data.paymentTermsDays)
          : "-",
    },
    items: data.items.map((item, index) => ({
      serialNumber: index + 1,
      name: item.name,
      quantity: item.quantity,
      unitPrice: formatMoney(item.unitPrice),
      discountPercent: item.discountPercent,
      taxableAmount: formatMoney(item.taxableAmount),
      taxAmount: formatMoney(item.taxAmount),
      lineTotal: formatMoney(item.lineTotal),
      codeLine:
        item.hsnCode || item.sacCode
          ? `${item.hsnCode ? `HSN: ${item.hsnCode}` : ""}${item.hsnCode && item.sacCode ? "   " : ""}${item.sacCode ? `SAC: ${item.sacCode}` : ""}`
          : "",
    })),
    lineItemsTaxableSum: formatMoney(data.lineItemsTaxableSum),
    taxableValue: formatMoney(data.subTotal),
    invoiceDiscountPercentAmount: formatMoney(data.invoiceDiscountPercentAmount),
    hasInvoiceLevelDiscount: data.hasInvoiceLevelDiscount,
    showInvoicePercentDiscount: !moneyIsZero(toMoneyString(data.discountPercent ?? "0")),
    showInvoiceFixedDiscount: !moneyIsZero(toMoneyString(data.discountAmount ?? "0")),
    discountFixedAmount: formatMoney(data.discountAmount ?? "0"),
    subTotal: formatMoney(data.subTotal),
    discountPercent: data.discountPercent ?? "0",
    discountAmount: formatMoney(data.discountAmount ?? "0"),
    totalTax: formatMoney(data.totalTax ?? "0"),
    showRoundOff: Number(roundOffAmount || "0") !== 0,
    roundOffAmount: formatMoney(roundOffAmount),
    totalAmount: formatMoney(data.totalAmount),
    paidAmount: formatMoney(data.paidAmount ?? "0"),
    balanceDue: formatMoney(data.balanceDue),
    notes: data.notes ?? "",
    hasNotes: Boolean((data.notes ?? "").trim()),
    notesHtml: new Handlebars.SafeString(formatInvoiceNotesHtml(data.notes)),
    taxSummary: {
      cgst: {
        rate: cgstRate.value,
        rateSuffix: cgstRate.suffix,
        amount: formatMoney(data.taxSummary?.cgst.amount ?? "0"),
      },
      sgst: {
        rate: sgstRate.value,
        rateSuffix: sgstRate.suffix,
        amount: formatMoney(data.taxSummary?.sgst.amount ?? "0"),
      },
      igst: {
        rate: igstRate.value,
        rateSuffix: igstRate.suffix,
        amount: formatMoney(data.taxSummary?.igst.amount ?? "0"),
      },
    },
    showPaymentBankDetails: Boolean(data.paymentBankDetails),
    paymentBankTitle: (data.paymentBankDetails?.label ?? "").trim() || "Bank details for payment",
    paymentBankLines: (() => {
      const b = data.paymentBankDetails;
      if (!b) return [];
      const lines = [
        `Account name: ${b.accountHolderName}`,
        `Account number: ${b.bankAccountNumber}`,
        b.bankName?.trim() ? `Bank: ${b.bankName.trim()}` : null,
        b.branchName?.trim() ? `Branch: ${b.branchName.trim()}` : null,
        b.ifscCode?.trim() ? `IFSC: ${b.ifscCode.trim()}` : null,
        b.bankCity?.trim() || b.bankState?.trim()
          ? `Location: ${[b.bankCity?.trim(), b.bankState?.trim()].filter(Boolean).join(", ")}`
          : null,
      ].filter((line): line is string => line != null && line.trim() !== "");
      return lines;
    })(),
  };
}

const templateCompileCache = new Map<string, Handlebars.TemplateDelegate>();

export function renderInvoiceHtml(
  data: InvoicePdfData,
  template?: InvoiceHtmlTemplateDefinition
): string {
  const selectedTemplate = template ?? {
    html: DEFAULT_INVOICE_HTML_TEMPLATE,
    css: DEFAULT_INVOICE_CSS_TEMPLATE,
  };
  const payload = buildTemplatePayload(data, selectedTemplate.css);
  const cacheKey = selectedTemplate.html;
  let compiled = templateCompileCache.get(cacheKey);
  if (!compiled) {
    compiled = Handlebars.compile(selectedTemplate.html);
    templateCompileCache.set(cacheKey, compiled);
    if (templateCompileCache.size > 100) {
      const firstKey = templateCompileCache.keys().next().value;
      if (firstKey) templateCompileCache.delete(firstKey);
    }
  }
  return compiled(payload);
}

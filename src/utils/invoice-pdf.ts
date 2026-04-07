import { fileURLToPath } from "node:url";
import { Document, Page, Text, View, StyleSheet, pdf, Font, Image } from "@react-pdf/renderer";
import React from "react";
import { buildFormattedAddress } from "./format-address.js";
import { moneySum } from "./money.js";

/** First 2 letters for logo fallback: first letter of first two words, or first two chars of name. */
function getInitialsFromBusinessName(name: string): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "?";
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const a = words[0].charAt(0);
    const b = words[1].charAt(0);
    return (a + b).toUpperCase().slice(0, 2);
  }
  return trimmed.slice(0, 2).toUpperCase();
}

interface InvoicePdfBusiness {
  name: string;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  street?: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  signatureUrl?: string | null;
  logoUrl?: string | null;
}

interface InvoicePdfParty {
  name: string;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

interface InvoicePdfItem {
  /** Item name; optional batch label (e.g. "Batch #1" or stock entry id) for Item/Batch column. */
  name: string;
  batchLabel?: string | null;
  hsnCode?: string | null;
  sacCode?: string | null;
  quantity: string;
  unitPrice: string;
  /** Item-level discount percentage (e.g. "0", "10"). */
  discountPercent: string;
  /** Item-level discount amount. */
  discountAmount: string;
  /** Amount before tax (taxable value). */
  taxableAmount: string;
  /** Tax amount (CGST+SGST+IGST) for this line. */
  taxAmount: string;
  /** Line total (taxable + tax) = net amount. */
  lineTotal: string;
  /** Alias for line total (Net Amount column). */
  taxTotal?: string;
}

/** Human-readable document title for PDF header by invoice type. */
const INVOICE_TYPE_LABELS: Record<string, string> = {
  SALE_INVOICE: "Tax Invoice",
  SALE_RETURN: "Credit Note",
  PURCHASE_INVOICE: "Purchase Invoice",
  PURCHASE_RETURN: "Purchase Return",
};

function getInvoiceDocumentTitle(invoiceType?: string | null): string {
  if (invoiceType && INVOICE_TYPE_LABELS[invoiceType]) {
    return INVOICE_TYPE_LABELS[invoiceType];
  }
  return "Invoice";
}

interface InvoicePdfData {
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate?: Date | null;
  /** Vendor's original bill reference (purchase documents). */
  originalBillNumber?: string | null;
  originalBillDate?: Date | null;
  paymentTermsDays?: number | null;
  /** SALE_INVOICE | SALE_RETURN | PURCHASE_INVOICE | PURCHASE_RETURN — used for document title in PDF. */
  invoiceType?: string | null;
  /** Dynamic role title for counterparty card (e.g. Customer/Vendor based on invoice type). */
  partyCardTitle?: string;
  business: InvoicePdfBusiness;
  /** Counterparty primary profile (billing/default address). */
  party: InvoicePdfParty;
  /** Optional delivery/consignee snapshot captured on invoice. */
  shippingParty?: InvoicePdfParty | null;
  items: InvoicePdfItem[];
  subTotal: string;
  discountAmount: string | null;
  discountPercent: string | null;
  /** Round-off amount applied to total (optional). */
  roundOffAmount?: string | null;
  totalTax: string | null;
  taxSummary?: {
    cgst: { rate: string; amount: string };
    sgst: { rate: string; amount: string };
    igst: { rate: string; amount: string };
  };
  totalAmount: string;
  paidAmount: string | null;
  balanceDue: string;
  isPaid?: boolean;
  notes?: string | null;
}

let fontsRegistered = false;

function registerFontsOnce() {
  if (fontsRegistered) return;

  const notoSansPath = fileURLToPath(new URL("../assets/fonts/NotoSans.ttf", import.meta.url));
  Font.register({
    family: "NotoSans",
    src: notoSansPath,
  });

  fontsRegistered = true;
}

const DEFAULT_CURRENCY_SYMBOL = "\u20B9";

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

function formatMoney(
  value: string | null | undefined,
  currencySymbol = DEFAULT_CURRENCY_SYMBOL
): string {
  return `${currencySymbol}${formatAmount(value)}`;
}

/** Format date for display (e.g. "13 Mar 2025"). */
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
  const d = value.getDate();
  const m = months[value.getMonth()];
  const y = value.getFullYear();
  return `${d} ${m} ${y}`;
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

function parseOriginalBillParts(
  originalBillNumber?: string | null,
  originalBillDate?: Date | null
): { number: string; date: Date | null } {
  const rawNo = originalBillNumber?.trim() ?? "";
  if (!rawNo) {
    return { number: "-", date: originalBillDate ?? null };
  }

  // Backward-compatible fallback for previously concatenated values like: "7989 · 7 Apr 2026"
  if (!originalBillDate && rawNo.includes("·")) {
    const [noPart, datePart] = rawNo.split(/\s*·\s*/, 2);
    const parsed = datePart ? new Date(datePart) : null;
    const validParsed = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      number: noPart?.trim() || "-",
      date: validParsed,
    };
  }

  return { number: rawNo, date: originalBillDate ?? null };
}

function estimateRowUnits(item: InvoicePdfItem): number {
  let units = 2;
  if (item.hsnCode || item.sacCode) units += 1;

  const extraName = Math.max(0, item.name.length - 30);
  units += Math.floor(extraName / 30);

  return Math.min(units, 6);
}

function chunkItemsForPages(items: InvoicePdfItem[]): InvoicePdfItem[][] {
  const firstPageCapacity = 34;
  const nextPageCapacity = 48;

  const chunks: InvoicePdfItem[][] = [];
  let current: InvoicePdfItem[] = [];
  let capacity = firstPageCapacity;
  let used = 0;

  for (const item of items) {
    const u = estimateRowUnits(item);
    if (current.length > 0 && used + u > capacity) {
      chunks.push(current);
      current = [];
      capacity = nextPageCapacity;
      used = 0;
    }

    current.push(item);
    used += u;
  }

  if (current.length) chunks.push(current);
  return chunks;
}

async function readWebStream(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  let done = false;
  while (!done) {
    const result = await reader.read();
    done = result.done;
    const value = result.value;
    if (value) {
      chunks.push(value);
      total += value.byteLength;
    }
  }

  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function readNodeStream(stream: NodeJS.ReadableStream): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let total = 0;

  await new Promise<void>((resolve, reject) => {
    stream.on("data", (chunk: Uint8Array) => {
      const u8 = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
      chunks.push(u8);
      total += u8.byteLength;
    });
    stream.on("end", () => resolve());
    stream.on("error", (err) => reject(err));
  });

  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

async function normalizePdfOutput(out: unknown): Promise<Uint8Array> {
  if (out instanceof Uint8Array) return out;
  if (out instanceof ArrayBuffer) return new Uint8Array(out);

  if (out && typeof (out as { arrayBuffer?: unknown }).arrayBuffer === "function") {
    const ab = await (out as { arrayBuffer: () => Promise<ArrayBuffer> }).arrayBuffer();
    return new Uint8Array(ab);
  }

  if (out && typeof (out as { getReader?: unknown }).getReader === "function") {
    return readWebStream(out as ReadableStream<Uint8Array>);
  }

  if (out && typeof (out as { on?: unknown }).on === "function") {
    return readNodeStream(out as NodeJS.ReadableStream);
  }

  throw new Error("Unsupported PDF output type from renderer");
}

export async function renderInvoicePdf(data: InvoicePdfData): Promise<Uint8Array> {
  registerFontsOnce();

  const styles = StyleSheet.create({
    page: {
      paddingTop: 32,
      paddingBottom: 36,
      paddingHorizontal: 32,
      fontSize: 10,
      color: "#111827",
      fontFamily: "NotoSans",
    },
    headerBar: {
      backgroundColor: "#111827",
      padding: 16,
      borderRadius: 8,
      marginBottom: 16,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
    },
    headerLeft: {
      flexGrow: 1,
      paddingRight: 12,
    },
    logoContainer: {
      width: 48,
      height: 48,
      marginRight: 12,
      borderRadius: 8,
      overflow: "hidden",
      backgroundColor: "#374151",
    },
    logoImage: {
      width: 48,
      height: 48,
      objectFit: "contain",
    },
    logoInitialsBox: {
      width: 48,
      height: 48,
      borderRadius: 8,
      backgroundColor: "#4B5563",
      justifyContent: "center",
      alignItems: "center",
    },
    logoInitialsText: {
      fontSize: 18,
      fontWeight: 700,
      color: "#FFFFFF",
    },
    headerBusinessName: {
      fontSize: 16,
      color: "#FFFFFF",
      fontWeight: 700,
    },
    headerMeta: {
      marginTop: 6,
      color: "#E5E7EB",
      fontSize: 9,
    },
    headerRight: {
      alignItems: "flex-end",
    },
    paidBadge: {
      marginTop: 6,
      paddingVertical: 3,
      paddingHorizontal: 8,
      borderRadius: 999,
      backgroundColor: "#F3F4F6",
      border: "1px solid #E5E7EB",
    },
    paidBadgeText: {
      fontSize: 9,
      fontWeight: 700,
      color: "#111827",
    },
    headerTitle: {
      fontSize: 18,
      color: "#FFFFFF",
      fontWeight: 700,
    },
    headerInvoiceNo: {
      marginTop: 4,
      color: "#E5E7EB",
      fontSize: 10,
    },
    metaCard: {
      border: "1px solid #E5E7EB",
      backgroundColor: "#F9FAFB",
      padding: 10,
      borderRadius: 8,
      marginBottom: 12,
    },
    metaLine: {
      fontSize: 9,
      color: "#374151",
      marginBottom: 2,
    },
    metaRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      gap: 12,
    },
    metaCol: {
      flexGrow: 1,
      flexBasis: 0,
    },
    metaColRight: {
      flexGrow: 1,
      flexBasis: 0,
      alignItems: "flex-end",
    },
    metaLineRight: {
      fontSize: 9,
      color: "#374151",
      marginBottom: 2,
      textAlign: "right" as const,
    },
    twoCol: {
      flexDirection: "row",
      gap: 12,
      marginBottom: 12,
    },
    threeCol: {
      flexDirection: "row",
      gap: 12,
      marginBottom: 12,
    },
    card: {
      flexGrow: 1,
      flexBasis: 0,
      border: "1px solid #E5E7EB",
      backgroundColor: "#F9FAFB",
      padding: 12,
      borderRadius: 8,
    },
    cardTitle: {
      fontSize: 10,
      color: "#111827",
      fontWeight: 700,
      marginBottom: 6,
    },
    cardName: {
      fontSize: 10,
      fontWeight: 700,
      marginBottom: 3,
    },
    muted: {
      fontSize: 9,
      color: "#4B5563",
      marginBottom: 2,
    },
    table: {
      border: "1px solid #E5E7EB",
      marginBottom: 12,
    },
    tableHeader: {
      backgroundColor: "#F3F4F6",
      paddingVertical: 8,
      paddingHorizontal: 10,
      flexDirection: "row",
      borderBottom: "1px solid #E5E7EB",
    },
    th: {
      fontSize: 9,
      fontWeight: 700,
      color: "#111827",
    },
    tr: {
      paddingVertical: 8,
      paddingHorizontal: 10,
      flexDirection: "row",
      borderBottom: "1px solid #F3F4F6",
    },
    trTotal: {
      paddingVertical: 10,
      paddingHorizontal: 10,
      flexDirection: "row",
      borderTop: "2px solid #9CA3AF",
      backgroundColor: "#E5E7EB",
    },
    trTotalText: {
      fontSize: 9,
      fontWeight: 700,
      color: "#111827",
    },
    td: {
      fontSize: 9,
      color: "#111827",
    },
    itemName: {
      fontSize: 9,
      color: "#111827",
      lineHeight: 1.2,
    },
    itemCode: {
      fontSize: 8,
      color: "#4B5563",
      lineHeight: 1.2,
    },
    colItem: { flexGrow: 1, flexBasis: 0, paddingRight: 8, minWidth: 0 },
    colQty: { width: 36, textAlign: "right" as const },
    colUnitPrice: { width: 58, textAlign: "right" as const },
    colDiscPct: { width: 44, textAlign: "right" as const },
    colTaxable: { width: 58, textAlign: "right" as const },
    colTaxAmt: { width: 56, textAlign: "right" as const },
    colNet: { width: 60, textAlign: "right" as const },
    /** Header cell wrappers: same width as column, align label right to match data */
    thCellRight: { flexDirection: "row" as const, justifyContent: "flex-end" as const },
    totalsWrap: {
      flexDirection: "row",
      justifyContent: "flex-end",
      marginBottom: 12,
    },
    taxCard: {
      border: "1px solid #E5E7EB",
      backgroundColor: "#F9FAFB",
      padding: 12,
      borderRadius: 8,
      marginBottom: 12,
    },
    taxTitle: {
      fontSize: 10,
      fontWeight: 700,
      marginBottom: 8,
    },
    taxRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    taxLeft: {
      fontSize: 9,
      color: "#374151",
    },
    taxRight: {
      fontSize: 9,
      color: "#111827",
    },
    totalsCard: {
      width: 240,
      border: "1px solid #E5E7EB",
      backgroundColor: "#F9FAFB",
      padding: 12,
      borderRadius: 8,
    },
    totalsLine: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 6,
    },
    totalsLabel: { fontSize: 9, color: "#374151" },
    totalsValue: { fontSize: 9, color: "#111827" },
    divider: {
      height: 1,
      backgroundColor: "#E5E7EB",
      marginVertical: 8,
    },
    totalEmphasis: { fontSize: 11, fontWeight: 700 },
    notesTitle: {
      fontSize: 10,
      fontWeight: 700,
      marginBottom: 6,
    },
    notesText: {
      fontSize: 9,
      color: "#374151",
      lineHeight: 1.35,
    },
    signatureSection: {
      marginTop: 24,
      flexDirection: "row",
      justifyContent: "flex-end",
    },
    signatureBox: {
      alignItems: "center",
      gap: 8,
    },
    signatureImage: {
      maxWidth: 120,
      maxHeight: 60,
      objectFit: "contain",
    },
    signatureLabel: {
      fontSize: 9,
      color: "#374151",
      borderTop: "1px solid #E5E7EB",
      paddingTop: 4,
      marginTop: 4,
    },
    footer: {
      position: "absolute",
      left: 32,
      right: 32,
      bottom: 16,
      flexDirection: "row",
      justifyContent: "space-between",
      color: "#6B7280",
      fontSize: 8,
    },
  });

  const h = React.createElement;

  const businessContact = [data.business.phone, data.business.email].filter(Boolean).join(" • ");
  const partyContact = [data.party.phone, data.party.email].filter(Boolean).join(" • ");

  const itemChunks = chunkItemsForPages(data.items);
  const isMultiPageItems = itemChunks.length > 1;

  const LogoOrInitials = () => {
    const logoUrl = data.business.logoUrl;
    if (logoUrl) {
      return h(
        View,
        { style: styles.logoContainer },
        h(Image, { src: logoUrl, style: styles.logoImage })
      );
    }
    const initials = getInitialsFromBusinessName(data.business.name || "Invoice");
    return h(
      View,
      { style: styles.logoInitialsBox },
      h(Text, { style: styles.logoInitialsText }, initials)
    );
  };

  const HeaderBar = () =>
    h(
      View,
      { style: styles.headerBar },
      h(
        View,
        { style: { flexDirection: "row", alignItems: "center", flexGrow: 1, paddingRight: 12 } },
        h(LogoOrInitials),
        h(
          View,
          { style: styles.headerLeft },
          h(Text, { style: styles.headerBusinessName }, data.business.name || "Invoice"),
          h(
            Text,
            { style: styles.headerMeta },
            data.business.gstin ? `GSTIN: ${data.business.gstin}` : "GSTIN: -",
            businessContact ? `   •   ${businessContact}` : ""
          )
        )
      ),
      h(
        View,
        { style: styles.headerRight },
        h(Text, { style: styles.headerTitle }, getInvoiceDocumentTitle(data.invoiceType)),
        h(Text, { style: styles.headerInvoiceNo }, `#${data.invoiceNumber}`),
        data.isPaid
          ? h(View, { style: styles.paidBadge }, h(Text, { style: styles.paidBadgeText }, "PAID"))
          : null
      )
    );

  const Footer = () =>
    h(
      View,
      { style: styles.footer, fixed: true },
      h(Text, null, "This is a system-generated invoice and does not require a signature."),
      h(Text, {
        render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) =>
          `Page ${pageNumber} of ${totalPages}`,
      })
    );

  /**
   * @param items — rows on this page
   * @param totalsBasis — when set, append a totals row summing Taxable / Tax / Net over these lines (all items on last items page, or same as items on single page)
   */
  const ItemsTable = (items: InvoicePdfItem[], totalsBasis?: InvoicePdfItem[]) => {
    const basis = totalsBasis;
    const showTotals = basis != null && basis.length > 0 && items.length > 0;
    const sumTaxable = showTotals ? moneySum(basis.map((i) => i.taxableAmount)) : "0.00";
    const sumTax = showTotals ? moneySum(basis.map((i) => i.taxAmount)) : "0.00";
    const sumNet = showTotals ? moneySum(basis.map((i) => i.lineTotal)) : "0.00";

    return h(
      View,
      { style: styles.table },
      h(
        View,
        { style: styles.tableHeader },
        h(View, { style: styles.colItem }, h(Text, { style: styles.th }, "Item")),
        h(
          View,
          { style: [styles.colQty, styles.thCellRight] },
          h(Text, { style: styles.th }, "Qty")
        ),
        h(
          View,
          { style: [styles.colUnitPrice, styles.thCellRight] },
          h(Text, { style: styles.th }, "Price")
        ),
        h(
          View,
          { style: [styles.colDiscPct, styles.thCellRight] },
          h(Text, { style: styles.th }, "Disc. %")
        ),
        h(
          View,
          { style: [styles.colTaxable, styles.thCellRight] },
          h(Text, { style: styles.th }, "Taxable")
        ),
        h(
          View,
          { style: [styles.colTaxAmt, styles.thCellRight] },
          h(Text, { style: styles.th }, "Tax")
        ),
        h(
          View,
          { style: [styles.colNet, styles.thCellRight] },
          h(Text, { style: styles.th }, "Net")
        )
      ),
      ...items.map((item, idx) => {
        const codeLine =
          item.hsnCode || item.sacCode
            ? `\n${item.hsnCode ? `HSN: ${item.hsnCode}` : ""}` +
              `${item.hsnCode && item.sacCode ? "   " : ""}` +
              `${item.sacCode ? `SAC: ${item.sacCode}` : ""}`
            : "";

        return h(
          View,
          { key: `${item.name}-${idx}`, style: styles.tr },
          h(
            Text,
            { style: [styles.itemName, styles.colItem] },
            item.name,
            codeLine ? h(Text, { style: styles.itemCode }, codeLine) : null
          ),
          h(Text, { style: [styles.td, styles.colQty] }, item.quantity),
          h(Text, { style: [styles.td, styles.colUnitPrice] }, formatMoney(item.unitPrice)),
          h(Text, { style: [styles.td, styles.colDiscPct] }, `${item.discountPercent}%`),
          h(Text, { style: [styles.td, styles.colTaxable] }, formatMoney(item.taxableAmount)),
          h(Text, { style: [styles.td, styles.colTaxAmt] }, formatMoney(item.taxAmount)),
          h(Text, { style: [styles.td, styles.colNet] }, formatMoney(item.lineTotal))
        );
      }),
      showTotals
        ? h(
            View,
            { style: styles.trTotal },
            h(Text, { style: [styles.trTotalText, styles.colItem] }, "Total"),
            h(Text, { style: [styles.trTotalText, styles.colQty] }, "—"),
            h(Text, { style: [styles.trTotalText, styles.colUnitPrice] }, "—"),
            h(Text, { style: [styles.trTotalText, styles.colDiscPct] }, "—"),
            h(Text, { style: [styles.trTotalText, styles.colTaxable] }, formatMoney(sumTaxable)),
            h(Text, { style: [styles.trTotalText, styles.colTaxAmt] }, formatMoney(sumTax)),
            h(Text, { style: [styles.trTotalText, styles.colNet] }, formatMoney(sumNet))
          )
        : null
    );
  };

  const isPurchaseDoc =
    data.invoiceType === "PURCHASE_INVOICE" || data.invoiceType === "PURCHASE_RETURN";

  const MetaCard = () =>
    (() => {
      if (isPurchaseDoc) {
        const original = parseOriginalBillParts(data.originalBillNumber, data.originalBillDate);
        return h(
          View,
          { style: styles.metaCard },
          h(
            View,
            { style: styles.metaRow },
            h(
              View,
              { style: styles.metaCol },
              h(
                Text,
                { style: styles.metaLine },
                `Purchase Bill Date: ${formatDate(data.invoiceDate)}`
              ),
              h(Text, { style: styles.metaLine }, `Due Date: ${formatDate(data.dueDate)}`)
            ),
            h(
              View,
              { style: styles.metaColRight },
              h(Text, { style: styles.metaLineRight }, `Original Bill No.: ${original.number}`),
              h(
                Text,
                { style: styles.metaLineRight },
                `Original Bill Date: ${formatDate(original.date)}`
              )
            )
          )
        );
      }
      return null;
    })();

  const BillCards = () => {
    if (isPurchaseDoc) {
      return h(
        View,
        { style: styles.twoCol },
        h(
          View,
          { style: styles.card },
          h(Text, { style: styles.cardTitle }, "Bill From"),
          h(Text, { style: styles.cardName }, data.party.name),
          h(Text, { style: styles.muted }, `GSTIN: ${data.party.gstin ?? "-"}`),
          partyContact ? h(Text, { style: styles.muted }, partyContact) : null,
          h(
            Text,
            { style: styles.muted },
            formatAddress(
              data.party.address,
              data.party.city,
              data.party.state,
              data.party.postalCode
            )
          )
        ),
        h(
          View,
          { style: styles.card },
          h(Text, { style: styles.cardTitle }, "Bill To"),
          h(Text, { style: styles.cardName }, data.business.name),
          h(Text, { style: styles.muted }, `GSTIN: ${data.business.gstin ?? "-"}`),
          businessContact ? h(Text, { style: styles.muted }, businessContact) : null,
          h(Text, { style: styles.muted }, buildFormattedAddress(data.business) || "-")
        )
      );
    }

    const shipping = data.shippingParty ?? null;
    const shippingDisplay = shipping ?? data.party;
    const shippingContact = [shippingDisplay.phone, shippingDisplay.email]
      .filter(Boolean)
      .join(" • ");

    return h(
      View,
      null,
      h(
        View,
        { style: styles.metaCard },
        h(
          View,
          { style: styles.metaRow },
          h(
            View,
            { style: styles.metaCol },
            h(Text, { style: styles.metaLine }, `Invoice Date: ${formatDate(data.invoiceDate)}`),
            h(Text, { style: styles.metaLine }, `Due Date: ${formatDate(data.dueDate)}`)
          ),
          h(
            View,
            { style: styles.metaCol },
            h(Text, { style: styles.cardTitle }, "Bill To"),
            h(Text, { style: styles.cardName }, data.party.name),
            h(Text, { style: styles.muted }, `GSTIN: ${data.party.gstin ?? "-"}`),
            partyContact ? h(Text, { style: styles.muted }, partyContact) : null,
            h(
              Text,
              { style: styles.muted },
              formatAddress(
                data.party.address,
                data.party.city,
                data.party.state,
                data.party.postalCode
              )
            )
          )
        )
      ),
      h(
        View,
        { style: styles.twoCol },
        h(
          View,
          { style: styles.card },
          h(Text, { style: styles.cardTitle }, "Bill From"),
          h(Text, { style: styles.cardName }, data.business.name),
          h(Text, { style: styles.muted }, `GSTIN: ${data.business.gstin ?? "-"}`),
          businessContact ? h(Text, { style: styles.muted }, businessContact) : null,
          h(Text, { style: styles.muted }, buildFormattedAddress(data.business) || "-")
        ),
        h(
          View,
          { style: styles.card },
          h(Text, { style: styles.cardTitle }, "Shipping Address"),
          h(Text, { style: styles.cardName }, shippingDisplay.name || "-"),
          h(Text, { style: styles.muted }, `GSTIN: ${shippingDisplay.gstin ?? "-"}`),
          shippingContact ? h(Text, { style: styles.muted }, shippingContact) : null,
          h(
            Text,
            { style: styles.muted },
            formatAddress(
              shippingDisplay.address,
              shippingDisplay.city,
              shippingDisplay.state,
              shippingDisplay.postalCode
            )
          )
        )
      )
    );
  };

  const TaxBreakdown = () =>
    data.taxSummary
      ? h(
          View,
          { style: styles.taxCard },
          h(Text, { style: styles.taxTitle }, "Tax Breakdown"),
          h(
            View,
            { style: styles.taxRow },
            h(Text, { style: styles.taxLeft }, `CGST (${data.taxSummary.cgst.rate})`),
            h(Text, { style: styles.taxRight }, formatMoney(data.taxSummary.cgst.amount))
          ),
          h(
            View,
            { style: styles.taxRow },
            h(Text, { style: styles.taxLeft }, `SGST (${data.taxSummary.sgst.rate})`),
            h(Text, { style: styles.taxRight }, formatMoney(data.taxSummary.sgst.amount))
          ),
          h(
            View,
            { style: styles.taxRow },
            h(Text, { style: styles.taxLeft }, `IGST (${data.taxSummary.igst.rate})`),
            h(Text, { style: styles.taxRight }, formatMoney(data.taxSummary.igst.amount))
          )
        )
      : null;

  const TotalsCard = () =>
    h(
      View,
      { style: styles.totalsWrap },
      h(
        View,
        { style: styles.totalsCard },
        h(
          View,
          { style: styles.totalsLine },
          h(Text, { style: styles.totalsLabel }, "Subtotal"),
          h(Text, { style: styles.totalsValue }, formatMoney(data.subTotal))
        ),
        h(
          View,
          { style: styles.totalsLine },
          h(Text, { style: styles.totalsLabel }, `Discount (${data.discountPercent ?? "0"}%)`),
          h(Text, { style: styles.totalsValue }, formatMoney(data.discountAmount ?? "0.00"))
        ),
        h(
          View,
          { style: styles.totalsLine },
          h(Text, { style: styles.totalsLabel }, "Total Tax"),
          h(Text, { style: styles.totalsValue }, formatMoney(data.totalTax ?? "0.00"))
        ),
        data.roundOffAmount != null &&
          data.roundOffAmount !== "" &&
          parseFloat(String(data.roundOffAmount)) !== 0
          ? h(
              View,
              { style: styles.totalsLine },
              h(Text, { style: styles.totalsLabel }, "Round Off"),
              h(Text, { style: styles.totalsValue }, formatMoney(data.roundOffAmount))
            )
          : null,
        h(View, { style: styles.divider }),
        h(
          View,
          { style: styles.totalsLine },
          h(Text, { style: [styles.totalsLabel, styles.totalEmphasis] }, "Total"),
          h(
            Text,
            { style: [styles.totalsValue, styles.totalEmphasis] },
            formatMoney(data.totalAmount)
          )
        ),
        h(
          View,
          { style: styles.totalsLine },
          h(Text, { style: styles.totalsLabel }, "Paid"),
          h(Text, { style: styles.totalsValue }, formatMoney(data.paidAmount ?? "0.00"))
        ),
        h(
          View,
          { style: styles.totalsLine },
          h(Text, { style: [styles.totalsLabel, styles.totalEmphasis] }, "Balance Due"),
          h(
            Text,
            { style: [styles.totalsValue, styles.totalEmphasis] },
            formatMoney(data.balanceDue)
          )
        )
      )
    );

  const NotesBlock = () =>
    data.notes
      ? h(
          View,
          null,
          h(Text, { style: styles.notesTitle }, "Notes"),
          h(Text, { style: styles.notesText }, data.notes)
        )
      : null;

  const SignatureBlock = () =>
    data.business.signatureUrl
      ? h(
          View,
          { style: styles.signatureSection },
          h(
            View,
            { style: styles.signatureBox },
            h(Image, { src: data.business.signatureUrl, style: styles.signatureImage }),
            h(Text, { style: styles.signatureLabel }, "Authorized Signature")
          )
        )
      : null;

  const pages: React.ReactElement[] = [];

  if (!isMultiPageItems) {
    pages.push(
      h(
        Page,
        { size: "A4", style: styles.page },
        HeaderBar(),
        MetaCard(),
        BillCards(),
        ItemsTable(data.items, data.items),
        TaxBreakdown(),
        TotalsCard(),
        NotesBlock(),
        SignatureBlock(),
        Footer()
      )
    );
  } else {
    const lastChunkIdx = itemChunks.length - 1;
    itemChunks.forEach((chunk, idx) => {
      pages.push(
        h(
          Page,
          { key: `items-page-${idx}`, size: "A4", style: styles.page },
          HeaderBar(),
          idx === 0 ? h(React.Fragment, null, MetaCard(), BillCards()) : null,
          ItemsTable(chunk, idx === lastChunkIdx ? data.items : undefined),
          Footer()
        )
      );
    });

    pages.push(
      h(
        Page,
        { key: "summary-page", size: "A4", style: styles.page },
        HeaderBar(),
        TaxBreakdown(),
        TotalsCard(),
        NotesBlock(),
        SignatureBlock(),
        Footer()
      )
    );
  }

  const doc = h(Document, null, ...pages);
  const out = await pdf(doc).toBuffer();
  return normalizePdfOutput(out);
}

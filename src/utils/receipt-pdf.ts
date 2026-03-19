import { Document, Page, Text, View, StyleSheet, pdf, Image } from "@react-pdf/renderer";
import React from "react";
import { registerNotoSansForPdf } from "./pdf-fonts.js";

export interface ReceiptPdfData {
  receiptNumber: string;
  receivedAt: Date;
  businessName: string;
  businessGstin?: string | null;
  businessEmail?: string | null;
  businessLogoUrl?: string | null;
  businessAddressLine?: string | null;
  businessPhone?: string | null;
  partyName: string;
  partyAddress?: string | null;
  partyPhone?: string | null;
  totalAmount: string;
  paymentMethod: string;
  referenceNumber?: string | null;
  notes?: string | null;
}

function getInitialsFromBusinessName(name: string): string {
  const trimmed = (name || "").trim();
  if (!trimmed) return "?";
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0].charAt(0) + words[1].charAt(0)).toUpperCase().slice(0, 2);
  }
  return trimmed.slice(0, 2).toUpperCase();
}

const CURRENCY = "\u20B9";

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
  return `${CURRENCY}${formatAmount(value)}`;
}

function formatDate(value: Date): string {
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

function humanizePaymentMethod(m: string): string {
  return m
    .split("_")
    .map((w) => w.charAt(0) + w.slice(1).toLowerCase())
    .join(" ");
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 32,
    paddingBottom: 40,
    paddingHorizontal: 36,
    fontSize: 10,
    color: "#111827",
    fontFamily: "NotoSans",
  },
  headerBar: {
    backgroundColor: "#111827",
    padding: 18,
    borderRadius: 8,
    marginBottom: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerLeft: { flexGrow: 1, paddingRight: 12 },
  logoContainer: {
    width: 52,
    height: 52,
    marginRight: 14,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#374151",
  },
  logoImage: { width: 52, height: 52, objectFit: "contain" },
  logoInitialsBox: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: "#4B5563",
    justifyContent: "center",
    alignItems: "center",
  },
  logoInitialsText: { fontSize: 18, fontWeight: 700, color: "#FFFFFF" },
  headerBusinessName: { fontSize: 17, color: "#FFFFFF", fontWeight: 700 },
  headerMeta: { marginTop: 6, color: "#D1D5DB", fontSize: 9, lineHeight: 1.4 },
  headerRight: { alignItems: "flex-end", justifyContent: "flex-start" },
  headerTitle: { fontSize: 20, color: "#FFFFFF", fontWeight: 700, letterSpacing: 0.3 },
  headerSubtitle: { marginTop: 4, color: "#9CA3AF", fontSize: 8 },
  headerDocNo: { marginTop: 8, color: "#E5E7EB", fontSize: 11, fontWeight: 700 },
  acknowledgment: {
    fontSize: 10,
    color: "#4B5563",
    textAlign: "center",
    marginBottom: 20,
    lineHeight: 1.5,
    paddingHorizontal: 24,
  },
  amountBand: {
    border: "2px solid #E5E7EB",
    borderRadius: 10,
    paddingVertical: 22,
    paddingHorizontal: 20,
    marginBottom: 20,
    backgroundColor: "#FAFAFA",
    alignItems: "center",
  },
  amountLabel: {
    fontSize: 9,
    color: "#6B7280",
    textTransform: "uppercase",
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  amountBig: { fontSize: 28, fontWeight: 700, color: "#111827", letterSpacing: 0.5 },
  twoCol: { flexDirection: "row", gap: 14, marginBottom: 18 },
  card: {
    flexGrow: 1,
    flexBasis: 0,
    border: "1px solid #E5E7EB",
    backgroundColor: "#FFFFFF",
    padding: 14,
    borderRadius: 8,
  },
  cardTitle: {
    fontSize: 8,
    color: "#6B7280",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 10,
    fontWeight: 700,
  },
  cardName: { fontSize: 12, fontWeight: 700, color: "#111827", marginBottom: 6 },
  muted: { fontSize: 9, color: "#4B5563", marginBottom: 4, lineHeight: 1.45 },
  detailRow: {
    flexDirection: "row",
    paddingVertical: 6,
    borderBottom: "1px solid #F3F4F6",
  },
  detailLabel: { width: "38%", fontSize: 9, color: "#6B7280" },
  detailValue: { width: "62%", fontSize: 9, color: "#111827", fontWeight: 700 },
  issuerCard: {
    border: "1px solid #E5E7EB",
    backgroundColor: "#F9FAFB",
    padding: 14,
    borderRadius: 8,
    marginBottom: 16,
  },
  issuerTitle: {
    fontSize: 8,
    color: "#6B7280",
    textTransform: "uppercase",
    letterSpacing: 0.8,
    marginBottom: 8,
    fontWeight: 700,
  },
  issuerName: { fontSize: 11, fontWeight: 700, marginBottom: 4 },
  notesTitle: { fontSize: 9, fontWeight: 700, color: "#374151", marginBottom: 6 },
  notesText: { fontSize: 9, color: "#4B5563", lineHeight: 1.45 },
  footer: {
    position: "absolute",
    left: 36,
    right: 36,
    bottom: 18,
    borderTop: "1px solid #E5E7EB",
    paddingTop: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  footerLeft: { flexGrow: 1, maxWidth: "72%" },
  footerText: { fontSize: 7, color: "#9CA3AF", lineHeight: 1.4 },
  footerPage: { fontSize: 7, color: "#9CA3AF" },
});

/** Returns the PDF document root (required by `pdf()` typings). */
function buildReceiptPdfDocument(data: ReceiptPdfData) {
  const h = React.createElement;
  const businessContact = [data.businessPhone, data.businessEmail].filter(Boolean).join(" • ");

  const LogoOrInitials = () => {
    if (data.businessLogoUrl) {
      return h(
        View,
        { style: styles.logoContainer },
        h(Image, { src: data.businessLogoUrl, style: styles.logoImage })
      );
    }
    const initials = getInitialsFromBusinessName(data.businessName || "Receipt");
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
          h(Text, { style: styles.headerBusinessName }, data.businessName || "Business"),
          h(
            Text,
            { style: styles.headerMeta },
            data.businessGstin ? `GSTIN ${data.businessGstin}` : "GSTIN —",
            businessContact ? `\n${businessContact}` : ""
          )
        )
      ),
      h(
        View,
        { style: styles.headerRight },
        h(Text, { style: styles.headerTitle }, "Receipt"),
        h(Text, { style: styles.headerSubtitle }, "Payment acknowledgement"),
        h(Text, { style: styles.headerDocNo }, data.receiptNumber)
      )
    );

  const detail = (label: string, value: string) =>
    h(
      View,
      { style: styles.detailRow, wrap: false },
      h(Text, { style: styles.detailLabel }, label),
      h(Text, { style: styles.detailValue }, value)
    );

  return h(
    Document,
    null,
    h(
      Page,
      { size: "A4", style: styles.page },
      HeaderBar(),
      h(
        Text,
        { style: styles.acknowledgment },
        "This document acknowledges that the below amount has been received from the payer. It is issued solely as proof of payment."
      ),
      h(
        View,
        { style: styles.amountBand },
        h(Text, { style: styles.amountLabel }, "Amount received"),
        h(Text, { style: styles.amountBig }, formatMoney(data.totalAmount))
      ),
      h(
        View,
        { style: styles.twoCol },
        h(
          View,
          { style: styles.card },
          h(Text, { style: styles.cardTitle }, "Received from"),
          h(Text, { style: styles.cardName }, data.partyName),
          data.partyPhone ? h(Text, { style: styles.muted }, data.partyPhone) : null,
          data.partyAddress ? h(Text, { style: styles.muted }, data.partyAddress) : null
        ),
        h(
          View,
          { style: styles.card },
          h(Text, { style: styles.cardTitle }, "Transaction details"),
          detail("Receipt no.", data.receiptNumber),
          detail("Date", formatDate(data.receivedAt)),
          detail("Payment mode", humanizePaymentMethod(data.paymentMethod)),
          data.referenceNumber
            ? detail("Reference", data.referenceNumber)
            : detail("Reference", "—")
        )
      ),
      h(
        View,
        { style: styles.issuerCard },
        h(Text, { style: styles.issuerTitle }, "Received for and on behalf of"),
        h(Text, { style: styles.issuerName }, data.businessName),
        data.businessGstin
          ? h(Text, { style: styles.muted }, `GSTIN: ${data.businessGstin}`)
          : null,
        data.businessAddressLine
          ? h(Text, { style: styles.muted }, data.businessAddressLine)
          : null,
        businessContact ? h(Text, { style: styles.muted }, businessContact) : null
      ),
      data.notes
        ? h(
            View,
            { style: { marginBottom: 12 } },
            h(Text, { style: styles.notesTitle }, "Remarks"),
            h(Text, { style: styles.notesText }, data.notes)
          )
        : null,
      h(
        View,
        { style: styles.footer, fixed: true },
        h(
          View,
          { style: styles.footerLeft },
          h(
            Text,
            { style: styles.footerText },
            "Computer-generated receipt. Valid as proof of payment unless disputed in writing. This is not a tax invoice."
          )
        ),
        h(Text, {
          style: styles.footerPage,
          render: ({ pageNumber, totalPages }: { pageNumber: number; totalPages: number }) =>
            `Page ${pageNumber} / ${totalPages}`,
        })
      )
    )
  );
}

export async function renderReceiptPdf(data: ReceiptPdfData): Promise<Uint8Array> {
  registerNotoSansForPdf();
  const doc = buildReceiptPdfDocument(data);
  const blob = await pdf(doc).toBlob();
  return new Uint8Array(await blob.arrayBuffer());
}

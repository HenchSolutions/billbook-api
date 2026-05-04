import { Document, Page, Text, View, pdf, Image } from "@react-pdf/renderer";
import React from "react";
import { receiptPdfStyles as styles } from "../templates/pdf/receipt/styles.js";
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
        h(Text, { style: styles.headerDocNo }, `#${data.receiptNumber}`)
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
            { style: styles.notesBox },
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

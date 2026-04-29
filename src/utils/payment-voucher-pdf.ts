import { Document, Page, Text, View, pdf } from "@react-pdf/renderer";
import React from "react";
import type { OutboundPaymentCategory } from "../constants/enums.js";
import { paymentVoucherPdfStyles as styles } from "../templates/pdf/payment-voucher/styles.js";
import { registerNotoSansForPdf } from "./pdf-fonts.js";

export interface PaymentVoucherPdfData {
  paymentNumber: string;
  paidAt: Date;
  category: OutboundPaymentCategory;
  businessName: string;
  businessGstin?: string | null;
  businessAddressLine?: string | null;
  businessPhone?: string | null;
  paidToName: string;
  paidToDetail?: string | null;
  amount: string;
  paymentMethod: string;
  referenceNumber?: string | null;
  notes?: string | null;
  linkedInvoiceNumber?: string | null;
  expenseCategory?: string | null;
}

const RUPEE = "\u20B9";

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

function categoryTitle(c: OutboundPaymentCategory): string {
  switch (c) {
    case "SALE_RETURN_REFUND":
      return "Refund (sale return)";
    case "PARTY_PAYMENT":
      return "Payment to party";
    case "EXPENSE":
      return "Expense";
    default:
      return "Outbound payment";
  }
}

/** Returns the PDF document root (required by `pdf()` typings). */
function buildPaymentVoucherDocument(data: PaymentVoucherPdfData) {
  const h = React.createElement;
  const modeRowStyle = data.referenceNumber
    ? styles.detailRow
    : [styles.detailRow, styles.detailRowLast];

  return h(
    Document,
    null,
    h(
      Page,
      { size: "A4", style: styles.page },
      h(
        View,
        { style: styles.headerBand },
        h(Text, { style: styles.headerCategory }, categoryTitle(data.category)),
        h(Text, { style: styles.headerDocType }, "Payment voucher"),
        h(
          View,
          { style: styles.headerMetaRow },
          h(
            View,
            { style: styles.metaBlock },
            h(Text, { style: styles.metaLabel }, "Voucher no."),
            h(Text, { style: styles.metaValue }, data.paymentNumber)
          ),
          h(
            View,
            { style: styles.metaBlock },
            h(Text, { style: styles.metaLabel }, "Date"),
            h(Text, { style: styles.metaValue }, formatDate(data.paidAt))
          )
        )
      ),
      h(
        View,
        { style: styles.body },
        h(
          View,
          { style: styles.sectionCard },
          h(Text, { style: styles.sectionLabel }, "Paid to"),
          h(Text, { style: styles.payeeName }, data.paidToName),
          data.paidToDetail ? h(Text, { style: styles.payeeHint }, data.paidToDetail) : null,
          data.linkedInvoiceNumber
            ? h(Text, { style: styles.linkLine }, `Linked document: ${data.linkedInvoiceNumber}`)
            : null,
          data.expenseCategory
            ? h(Text, { style: styles.linkLine }, `Category: ${data.expenseCategory}`)
            : null
        ),
        h(
          View,
          { style: styles.amountHero },
          h(Text, { style: styles.amountHeroLabel }, "Amount paid"),
          h(Text, { style: styles.amountHeroValue }, `${RUPEE}${formatAmount(data.amount)}`)
        ),
        h(
          View,
          { style: styles.detailsCard },
          h(
            View,
            { style: modeRowStyle },
            h(Text, { style: styles.detailKey }, "Payment mode"),
            h(Text, { style: styles.detailVal }, data.paymentMethod.replace(/_/g, " "))
          ),
          data.referenceNumber
            ? h(
                View,
                { style: [styles.detailRow, styles.detailRowLast] },
                h(Text, { style: styles.detailKey }, "Reference"),
                h(Text, { style: styles.detailVal }, data.referenceNumber)
              )
            : null
        ),
        data.notes
          ? h(
              View,
              { style: styles.notesBlock },
              h(Text, { style: styles.notesLabel }, "Notes"),
              h(Text, { style: styles.notesBody }, data.notes)
            )
          : null,
        h(
          View,
          { style: styles.paidByCard },
          h(Text, { style: styles.sectionLabel }, "Paid by"),
          h(Text, { style: styles.paidByName }, data.businessName),
          data.businessGstin
            ? h(Text, { style: styles.paidByLine }, `GSTIN: ${data.businessGstin}`)
            : null,
          data.businessAddressLine
            ? h(Text, { style: styles.paidByLine }, data.businessAddressLine)
            : null,
          data.businessPhone
            ? h(Text, { style: styles.paidByLine }, `Phone: ${data.businessPhone}`)
            : null
        ),
        h(
          Text,
          { style: styles.footerNote },
          "Computer-generated payment record for your books. Retain for accounting and audit purposes."
        )
      )
    )
  );
}

export async function renderPaymentVoucherPdf(data: PaymentVoucherPdfData): Promise<Uint8Array> {
  registerNotoSansForPdf();
  const blob = await pdf(buildPaymentVoucherDocument(data)).toBlob();
  return new Uint8Array(await blob.arrayBuffer());
}

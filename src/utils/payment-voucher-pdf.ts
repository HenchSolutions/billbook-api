import { Document, Page, Text, View, StyleSheet, pdf } from "@react-pdf/renderer";
import React from "react";
import type { OutboundPaymentCategory } from "../constants/enums.js";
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
      return "Refund payment (Sale return)";
    case "PARTY_PAYMENT":
      return "Payment to party";
    case "EXPENSE":
      return "Expense payment";
    default:
      return "Payment voucher";
  }
}

const styles = StyleSheet.create({
  page: { padding: 40, fontFamily: "NotoSans", fontSize: 10 },
  title: { fontSize: 16, marginBottom: 4, textAlign: "center" },
  subtitle: { fontSize: 9, color: "#666", textAlign: "center", marginBottom: 16 },
  row: { flexDirection: "row", marginBottom: 6 },
  label: { width: "35%", color: "#444" },
  value: { width: "65%" },
  box: { borderWidth: 1, borderColor: "#ccc", padding: 12, marginVertical: 12 },
  amountBig: { fontSize: 20, textAlign: "center", marginVertical: 6 },
  footer: { marginTop: 20, fontSize: 8, color: "#888", textAlign: "center" },
});

/** Returns the PDF document root (required by `pdf()` typings). */
function buildPaymentVoucherDocument(data: PaymentVoucherPdfData) {
  const h = React.createElement;
  return h(
    Document,
    null,
    h(
      Page,
      { size: "A4", style: styles.page },
      h(Text, { style: styles.title }, categoryTitle(data.category)),
      h(Text, { style: styles.subtitle }, "Payment voucher"),
      h(
        View,
        { style: styles.row },
        h(Text, { style: styles.label }, "Voucher No."),
        h(Text, { style: styles.value }, data.paymentNumber)
      ),
      h(
        View,
        { style: styles.row },
        h(Text, { style: styles.label }, "Date"),
        h(Text, { style: styles.value }, formatDate(data.paidAt))
      ),
      h(
        View,
        { style: { marginTop: 14 } },
        h(Text, { style: { fontSize: 11, marginBottom: 4 } }, "Paid to"),
        h(Text, { style: { fontSize: 13 } }, data.paidToName),
        data.paidToDetail
          ? h(Text, { style: { marginTop: 2, color: "#444" } }, data.paidToDetail)
          : null,
        data.linkedInvoiceNumber
          ? h(Text, { style: { marginTop: 4 } }, `Linked document: ${data.linkedInvoiceNumber}`)
          : null,
        data.expenseCategory
          ? h(Text, { style: { marginTop: 4 } }, `Expense type: ${data.expenseCategory}`)
          : null
      ),
      h(
        View,
        { style: styles.box },
        h(Text, { style: { textAlign: "center", color: "#444" } }, "Amount paid"),
        h(Text, { style: styles.amountBig }, `Rs. ${formatAmount(data.amount)}`),
        h(
          View,
          { style: styles.row },
          h(Text, { style: styles.label }, "Mode"),
          h(Text, { style: styles.value }, data.paymentMethod.replace(/_/g, " "))
        ),
        data.referenceNumber
          ? h(
              View,
              { style: styles.row },
              h(Text, { style: styles.label }, "Reference"),
              h(Text, { style: styles.value }, data.referenceNumber)
            )
          : null
      ),
      data.notes
        ? h(
            View,
            null,
            h(Text, { style: styles.label }, "Notes"),
            h(Text, { style: { marginTop: 4 } }, data.notes)
          )
        : null,
      h(
        View,
        { style: { marginTop: 18 } },
        h(Text, { style: { fontSize: 11 } }, "Paid by"),
        h(Text, { style: { fontSize: 12, marginTop: 4 } }, data.businessName),
        data.businessGstin ? h(Text, null, `GSTIN: ${data.businessGstin}`) : null,
        data.businessAddressLine
          ? h(Text, { style: { marginTop: 4 } }, data.businessAddressLine)
          : null,
        data.businessPhone ? h(Text, null, `Phone: ${data.businessPhone}`) : null
      ),
      h(Text, { style: styles.footer }, "Computer-generated payment record for your books.")
    )
  );
}

export async function renderPaymentVoucherPdf(data: PaymentVoucherPdfData): Promise<Uint8Array> {
  registerNotoSansForPdf();
  const blob = await pdf(buildPaymentVoucherDocument(data)).toBlob();
  return new Uint8Array(await blob.arrayBuffer());
}

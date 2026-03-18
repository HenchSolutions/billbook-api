import { Document, Page, Text, View, StyleSheet, pdf } from "@react-pdf/renderer";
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

function VoucherDoc({ data }: { data: PaymentVoucherPdfData }) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <Text style={styles.title}>{categoryTitle(data.category)}</Text>
        <Text style={styles.subtitle}>Payment voucher</Text>

        <View style={styles.row}>
          <Text style={styles.label}>Voucher No.</Text>
          <Text style={styles.value}>{data.paymentNumber}</Text>
        </View>
        <View style={styles.row}>
          <Text style={styles.label}>Date</Text>
          <Text style={styles.value}>{formatDate(data.paidAt)}</Text>
        </View>

        <View style={{ marginTop: 14 }}>
          <Text style={{ fontSize: 11, marginBottom: 4 }}>Paid to</Text>
          <Text style={{ fontSize: 13 }}>{data.paidToName}</Text>
          {data.paidToDetail ? (
            <Text style={{ marginTop: 2, color: "#444" }}>{data.paidToDetail}</Text>
          ) : null}
          {data.linkedInvoiceNumber ? (
            <Text style={{ marginTop: 4 }}>Linked document: {data.linkedInvoiceNumber}</Text>
          ) : null}
          {data.expenseCategory ? (
            <Text style={{ marginTop: 4 }}>Expense type: {data.expenseCategory}</Text>
          ) : null}
        </View>

        <View style={styles.box}>
          <Text style={{ textAlign: "center", color: "#444" }}>Amount paid</Text>
          <Text style={styles.amountBig}>Rs. {formatAmount(data.amount)}</Text>
          <View style={styles.row}>
            <Text style={styles.label}>Mode</Text>
            <Text style={styles.value}>{data.paymentMethod.replace(/_/g, " ")}</Text>
          </View>
          {data.referenceNumber ? (
            <View style={styles.row}>
              <Text style={styles.label}>Reference</Text>
              <Text style={styles.value}>{data.referenceNumber}</Text>
            </View>
          ) : null}
        </View>

        {data.notes ? (
          <View>
            <Text style={styles.label}>Notes</Text>
            <Text style={{ marginTop: 4 }}>{data.notes}</Text>
          </View>
        ) : null}

        <View style={{ marginTop: 18 }}>
          <Text style={{ fontSize: 11 }}>Paid by</Text>
          <Text style={{ fontSize: 12, marginTop: 4 }}>{data.businessName}</Text>
          {data.businessGstin ? <Text>GSTIN: {data.businessGstin}</Text> : null}
          {data.businessAddressLine ? (
            <Text style={{ marginTop: 4 }}>{data.businessAddressLine}</Text>
          ) : null}
          {data.businessPhone ? <Text>Phone: {data.businessPhone}</Text> : null}
        </View>

        <Text style={styles.footer}>Computer-generated payment record for your books.</Text>
      </Page>
    </Document>
  );
}

export async function renderPaymentVoucherPdf(data: PaymentVoucherPdfData): Promise<Uint8Array> {
  registerNotoSansForPdf();
  const stream = await pdf(<VoucherDoc data={data} />).toBlob();
  const buf = await stream.arrayBuffer();
  return new Uint8Array(buf);
}

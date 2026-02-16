import { Document, Page, Text, View, StyleSheet, pdf } from "@react-pdf/renderer";

interface InvoicePdfBusiness {
  name: string;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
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
  name: string;
  hsnCode?: string | null;
  sacCode?: string | null;
  quantity: string;
  unitPrice: string;
  lineTotal: string;
  taxTotal: string;
}

interface InvoicePdfData {
  invoiceNumber: string;
  invoiceDate: Date;
  dueDate?: Date | null;
  business: InvoicePdfBusiness;
  party: InvoicePdfParty;
  items: InvoicePdfItem[];
  subTotal: string;
  discountAmount: string | null;
  discountPercent: string | null;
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

const DEFAULT_CURRENCY_SYMBOL = "\u20B9";

function formatMoney(value: string | null | undefined, currencySymbol = DEFAULT_CURRENCY_SYMBOL): string {
  const raw = (value ?? "0").toString();
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;

  // Prefer en-IN formatting (Indian SaaS billing). If Intl isn't present,
  // fall back to a basic fixed-decimal string.
  try {
    const formatted = new Intl.NumberFormat("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(n);
    return `${currencySymbol}${formatted}`;
  } catch {
    return `${currencySymbol}${n.toFixed(2)}`;
  }
}

function formatDate(value?: Date | null): string {
  if (!value) return "-";
  const yyyy = value.getFullYear();
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  const dd = String(value.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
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

function estimateRowUnits(item: InvoicePdfItem): number {
  // Heuristic for pagination. Goal: avoid overflow and keep layouts stable.
  // Base row (name + amounts)
  let units = 2;

  // Extra line for HSN/SAC
  if (item.hsnCode || item.sacCode) units += 1;

  // Longer names often wrap; add units per ~30 chars after first 30.
  const extraName = Math.max(0, item.name.length - 30);
  units += Math.floor(extraName / 30);

  return Math.min(units, 6);
}

function chunkItemsForPages(items: InvoicePdfItem[]): InvoicePdfItem[][] {
  // Conservative capacities so we don't accidentally overflow.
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

  // Blob-like
  if (out && typeof (out as { arrayBuffer?: unknown }).arrayBuffer === "function") {
    const ab = await (out as { arrayBuffer: () => Promise<ArrayBuffer> }).arrayBuffer();
    return new Uint8Array(ab);
  }

  // Web ReadableStream
  if (out && typeof (out as { getReader?: unknown }).getReader === "function") {
    return readWebStream(out as ReadableStream<Uint8Array>);
  }

  // Node stream
  if (out && typeof (out as { on?: unknown }).on === "function") {
    return readNodeStream(out as NodeJS.ReadableStream);
  }

  throw new Error("Unsupported PDF output type from renderer");
}

export async function renderInvoicePdf(data: InvoicePdfData): Promise<Uint8Array> {
  const styles = StyleSheet.create({
    page: {
      paddingTop: 32,
      paddingBottom: 36,
      paddingHorizontal: 32,
      fontSize: 10,
      color: "#111827",
      // React-PDF defaults to Helvetica. Some PDF viewers/fonts may not render
      // the rupee glyph in that default subset; Times-Roman tends to be safer.
      fontFamily: "Times-Roman",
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
    twoCol: {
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
    colItem: { flexGrow: 1, flexBasis: 0, paddingRight: 8 },
    colQty: { width: 48, textAlign: "right" },
    colUnit: { width: 70, textAlign: "right" },
    colTax: { width: 70, textAlign: "right" },
    colTotal: { width: 80, textAlign: "right" },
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

  const businessContact = [data.business.phone, data.business.email].filter(Boolean).join(" • ");
  const partyContact = [data.party.phone, data.party.email].filter(Boolean).join(" • ");

  const itemChunks = chunkItemsForPages(data.items);
  const isMultiPageItems = itemChunks.length > 1;

  const HeaderBar = () => (
    <View style={styles.headerBar}>
      <View style={styles.headerLeft}>
        <Text style={styles.headerBusinessName}>{data.business.name || "Invoice"}</Text>
        <Text style={styles.headerMeta}>
          {data.business.gstin ? `GSTIN: ${data.business.gstin}` : "GSTIN: -"}
          {businessContact ? `   •   ${businessContact}` : ""}
        </Text>
      </View>
      <View style={styles.headerRight}>
        <Text style={styles.headerTitle}>INVOICE</Text>
        <Text style={styles.headerInvoiceNo}>#{data.invoiceNumber}</Text>
        {data.isPaid ? (
          <View style={styles.paidBadge}>
            <Text style={styles.paidBadgeText}>PAID</Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  const Footer = () => (
    <View style={styles.footer} fixed>
      <Text>This is a system-generated invoice and does not require a signature.</Text>
      <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
    </View>
  );

  const ItemsTable = ({ items }: { items: InvoicePdfItem[] }) => (
    <View style={styles.table}>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, styles.colItem]}>Item</Text>
        <Text style={[styles.th, styles.colQty]}>Qty</Text>
        <Text style={[styles.th, styles.colUnit]}>Unit</Text>
        <Text style={[styles.th, styles.colTax]}>Tax</Text>
        <Text style={[styles.th, styles.colTotal]}>Total</Text>
      </View>

      {items.map((item, idx) => (
        <View key={`${item.name}-${idx}`} style={styles.tr}>
          <Text style={[styles.itemName, styles.colItem]}>
            {item.name}
            {item.hsnCode || item.sacCode ? (
              <Text style={styles.itemCode}>
                {`\n${item.hsnCode ? `HSN: ${item.hsnCode}` : ""}`}
                {item.hsnCode && item.sacCode ? "   " : ""}
                {`${item.sacCode ? `SAC: ${item.sacCode}` : ""}`}
              </Text>
            ) : null}
          </Text>
          <Text style={[styles.td, styles.colQty]}>{item.quantity}</Text>
          <Text style={[styles.td, styles.colUnit]}>{formatMoney(item.unitPrice)}</Text>
          <Text style={[styles.td, styles.colTax]}>{formatMoney(item.taxTotal)}</Text>
          <Text style={[styles.td, styles.colTotal]}>{formatMoney(item.lineTotal)}</Text>
        </View>
      ))}
    </View>
  );

  const InvoiceDoc = () => (
    <Document>
      {!isMultiPageItems ? (
        <Page size="A4" style={styles.page}>
          <HeaderBar />

          <View style={styles.metaCard}>
            <Text style={styles.metaLine}>Invoice Date: {formatDate(data.invoiceDate)}</Text>
            <Text style={styles.metaLine}>Due Date: {formatDate(data.dueDate)}</Text>
          </View>

          <View style={styles.twoCol}>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Bill From</Text>
              <Text style={styles.cardName}>{data.business.name}</Text>
              <Text style={styles.muted}>GSTIN: {data.business.gstin ?? "-"}</Text>
              {businessContact ? <Text style={styles.muted}>{businessContact}</Text> : null}
              <Text style={styles.muted}>
                {formatAddress(
                  data.business.address,
                  data.business.city,
                  data.business.state,
                  data.business.postalCode
                )}
              </Text>
            </View>
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Bill To</Text>
              <Text style={styles.cardName}>{data.party.name}</Text>
              <Text style={styles.muted}>GSTIN: {data.party.gstin ?? "-"}</Text>
              {partyContact ? <Text style={styles.muted}>{partyContact}</Text> : null}
              <Text style={styles.muted}>
                {formatAddress(
                  data.party.address,
                  data.party.city,
                  data.party.state,
                  data.party.postalCode
                )}
              </Text>
            </View>
          </View>

          <ItemsTable items={data.items} />

          {data.taxSummary ? (
            <View style={styles.taxCard}>
              <Text style={styles.taxTitle}>Tax Breakdown</Text>
              <View style={styles.taxRow}>
                <Text style={styles.taxLeft}>CGST ({data.taxSummary.cgst.rate})</Text>
                <Text style={styles.taxRight}>{formatMoney(data.taxSummary.cgst.amount)}</Text>
              </View>
              <View style={styles.taxRow}>
                <Text style={styles.taxLeft}>SGST ({data.taxSummary.sgst.rate})</Text>
                <Text style={styles.taxRight}>{formatMoney(data.taxSummary.sgst.amount)}</Text>
              </View>
              <View style={styles.taxRow}>
                <Text style={styles.taxLeft}>IGST ({data.taxSummary.igst.rate})</Text>
                <Text style={styles.taxRight}>{formatMoney(data.taxSummary.igst.amount)}</Text>
              </View>
            </View>
          ) : null}

          <View style={styles.totalsWrap}>
            <View style={styles.totalsCard}>
              <View style={styles.totalsLine}>
                <Text style={styles.totalsLabel}>Subtotal</Text>
                <Text style={styles.totalsValue}>{formatMoney(data.subTotal)}</Text>
              </View>
              <View style={styles.totalsLine}>
                <Text style={styles.totalsLabel}>Discount ({data.discountPercent ?? "0"}%)</Text>
                <Text style={styles.totalsValue}>{formatMoney(data.discountAmount ?? "0.00")}</Text>
              </View>
              <View style={styles.totalsLine}>
                <Text style={styles.totalsLabel}>Total Tax</Text>
                <Text style={styles.totalsValue}>{formatMoney(data.totalTax ?? "0.00")}</Text>
              </View>

              <View style={styles.divider} />

              <View style={styles.totalsLine}>
                <Text style={[styles.totalsLabel, styles.totalEmphasis]}>Total</Text>
                <Text style={[styles.totalsValue, styles.totalEmphasis]}>
                  {formatMoney(data.totalAmount)}
                </Text>
              </View>
              <View style={styles.totalsLine}>
                <Text style={styles.totalsLabel}>Paid</Text>
                <Text style={styles.totalsValue}>{formatMoney(data.paidAmount ?? "0.00")}</Text>
              </View>
              <View style={styles.totalsLine}>
                <Text style={[styles.totalsLabel, styles.totalEmphasis]}>Balance Due</Text>
                <Text style={[styles.totalsValue, styles.totalEmphasis]}>
                  {formatMoney(data.balanceDue)}
                </Text>
              </View>
            </View>
          </View>

          {data.notes ? (
            <View>
              <Text style={styles.notesTitle}>Notes</Text>
              <Text style={styles.notesText}>{data.notes}</Text>
            </View>
          ) : null}

          <Footer />
        </Page>
      ) : (
        <>
          {itemChunks.map((chunk, i) => (
            <Page key={`items-page-${i}`} size="A4" style={styles.page}>
              <HeaderBar />

              {i === 0 ? (
                <>
                  <View style={styles.metaCard}>
                    <Text style={styles.metaLine}>
                      Invoice Date: {formatDate(data.invoiceDate)}
                    </Text>
                    <Text style={styles.metaLine}>Due Date: {formatDate(data.dueDate)}</Text>
                  </View>

                  <View style={styles.twoCol}>
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>Bill From</Text>
                      <Text style={styles.cardName}>{data.business.name}</Text>
                      <Text style={styles.muted}>GSTIN: {data.business.gstin ?? "-"}</Text>
                      {businessContact ? <Text style={styles.muted}>{businessContact}</Text> : null}
                      <Text style={styles.muted}>
                        {formatAddress(
                          data.business.address,
                          data.business.city,
                          data.business.state,
                          data.business.postalCode
                        )}
                      </Text>
                    </View>
                    <View style={styles.card}>
                      <Text style={styles.cardTitle}>Bill To</Text>
                      <Text style={styles.cardName}>{data.party.name}</Text>
                      <Text style={styles.muted}>GSTIN: {data.party.gstin ?? "-"}</Text>
                      {partyContact ? <Text style={styles.muted}>{partyContact}</Text> : null}
                      <Text style={styles.muted}>
                        {formatAddress(
                          data.party.address,
                          data.party.city,
                          data.party.state,
                          data.party.postalCode
                        )}
                      </Text>
                    </View>
                  </View>
                </>
              ) : null}

              <ItemsTable items={chunk} />

              <Footer />
            </Page>
          ))}

          <Page key="summary-page" size="A4" style={styles.page}>
            <HeaderBar />

            {data.taxSummary ? (
              <View style={styles.taxCard}>
                <Text style={styles.taxTitle}>Tax Breakdown</Text>
                <View style={styles.taxRow}>
                  <Text style={styles.taxLeft}>CGST ({data.taxSummary.cgst.rate})</Text>
                  <Text style={styles.taxRight}>{formatMoney(data.taxSummary.cgst.amount)}</Text>
                </View>
                <View style={styles.taxRow}>
                  <Text style={styles.taxLeft}>SGST ({data.taxSummary.sgst.rate})</Text>
                  <Text style={styles.taxRight}>{formatMoney(data.taxSummary.sgst.amount)}</Text>
                </View>
                <View style={styles.taxRow}>
                  <Text style={styles.taxLeft}>IGST ({data.taxSummary.igst.rate})</Text>
                  <Text style={styles.taxRight}>{formatMoney(data.taxSummary.igst.amount)}</Text>
                </View>
              </View>
            ) : null}

            <View style={styles.totalsWrap}>
              <View style={styles.totalsCard}>
                <View style={styles.totalsLine}>
                  <Text style={styles.totalsLabel}>Subtotal</Text>
                  <Text style={styles.totalsValue}>{formatMoney(data.subTotal)}</Text>
                </View>
                <View style={styles.totalsLine}>
                  <Text style={styles.totalsLabel}>Discount ({data.discountPercent ?? "0"}%)</Text>
                  <Text style={styles.totalsValue}>
                    {formatMoney(data.discountAmount ?? "0.00")}
                  </Text>
                </View>
                <View style={styles.totalsLine}>
                  <Text style={styles.totalsLabel}>Total Tax</Text>
                  <Text style={styles.totalsValue}>{formatMoney(data.totalTax ?? "0.00")}</Text>
                </View>

                <View style={styles.divider} />

                <View style={styles.totalsLine}>
                  <Text style={[styles.totalsLabel, styles.totalEmphasis]}>Total</Text>
                  <Text style={[styles.totalsValue, styles.totalEmphasis]}>
                    {formatMoney(data.totalAmount)}
                  </Text>
                </View>
                <View style={styles.totalsLine}>
                  <Text style={styles.totalsLabel}>Paid</Text>
                  <Text style={styles.totalsValue}>{formatMoney(data.paidAmount ?? "0.00")}</Text>
                </View>
                <View style={styles.totalsLine}>
                  <Text style={[styles.totalsLabel, styles.totalEmphasis]}>Balance Due</Text>
                  <Text style={[styles.totalsValue, styles.totalEmphasis]}>
                    {formatMoney(data.balanceDue)}
                  </Text>
                </View>
              </View>
            </View>

            {data.notes ? (
              <View>
                <Text style={styles.notesTitle}>Notes</Text>
                <Text style={styles.notesText}>{data.notes}</Text>
              </View>
            ) : null}

            <Footer />
          </Page>
        </>
      )}
    </Document>
  );

  const out = await pdf(<InvoiceDoc />).toBuffer();
  return normalizePdfOutput(out);
}

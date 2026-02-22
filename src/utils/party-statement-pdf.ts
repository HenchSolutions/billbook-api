import { fileURLToPath } from "node:url";
import type { DocumentProps } from "@react-pdf/renderer";
import { Document, Font, Page, StyleSheet, Text, View, pdf } from "@react-pdf/renderer";
import React from "react";

/**
 * Builds formatted address from structured fields.
 * Falls back to legacy address field if structured fields are not available.
 */
function buildFormattedAddress(entity: {
  street?: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  address?: string | null;
}): string {
  const parts: string[] = [];

  if (entity.street) parts.push(entity.street);
  if (entity.area) parts.push(entity.area);
  if (entity.city) parts.push(entity.city);
  if (entity.state) parts.push(entity.state);
  if (entity.pincode) parts.push(entity.pincode);
  if (entity.country && entity.country !== "India") parts.push(entity.country);

  if (parts.length > 0) {
    return parts.join(", ");
  }

  // Fallback to legacy address field
  return entity.address || "";
}

interface StatementPdfBusiness {
  name: string;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  // New structured address fields
  street?: string | null;
  area?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  country?: string | null;
  // Legacy field (fallback)
  address?: string | null;
  postalCode?: string | null;
}

interface StatementPdfParty {
  name: string;
  gstin?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  postalCode?: string | null;
}

export interface StatementPdfEntry {
  createdAt: Date;
  entryType: string;
  referenceType?: string | null;
  referenceId?: number | null;
  debitAmount?: string | null;
  creditAmount?: string | null;
  runningBalance: string;
}

export interface PartyStatementPdfData {
  business: StatementPdfBusiness;
  party: StatementPdfParty;
  period: { startDate: Date; endDate: Date };
  openingBalance: string;
  closingBalance: string;
  totals: { debit: string; credit: string };
  entries: StatementPdfEntry[];
}

let fontsRegistered = false;

function registerFontsOnce() {
  if (fontsRegistered) return;

  const notoSansPath = fileURLToPath(new URL("../assets/fonts/NotoSans.ttf", import.meta.url));
  Font.register({ family: "NotoSans", src: notoSansPath });
  fontsRegistered = true;
}

function formatDate(value?: Date | null): string {
  if (!value) return "-";
  const yyyy = value.getFullYear();
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  const dd = String(value.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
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

function chunkEntries(entries: StatementPdfEntry[]): StatementPdfEntry[][] {
  const firstPageCapacity = 32;
  const nextPageCapacity = 44;

  const chunks: StatementPdfEntry[][] = [];
  let current: StatementPdfEntry[] = [];
  let capacity = firstPageCapacity;

  for (const e of entries) {
    if (current.length >= capacity) {
      chunks.push(current);
      current = [];
      capacity = nextPageCapacity;
    }
    current.push(e);
  }

  if (current.length) chunks.push(current);
  return chunks;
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

function StatementDocument({ data }: { data: PartyStatementPdfData }) {
  const el = React.createElement;

  const styles = StyleSheet.create({
    page: {
      paddingTop: 28,
      paddingBottom: 32,
      paddingHorizontal: 28,
      fontSize: 10,
      color: "#111827",
      fontFamily: "NotoSans",
    },
    headerBar: {
      backgroundColor: "#111827",
      padding: 14,
      borderRadius: 8,
      marginBottom: 14,
    },
    headerTitle: { fontSize: 15, color: "#FFFFFF", fontWeight: 700 },
    headerSub: { marginTop: 4, fontSize: 9, color: "#E5E7EB" },
    section: { marginBottom: 10 },
    row: { flexDirection: "row", justifyContent: "space-between" },
    box: {
      borderWidth: 1,
      borderColor: "#E5E7EB",
      borderRadius: 8,
      padding: 10,
    },
    boxTitle: { fontSize: 10, fontWeight: 700, marginBottom: 6 },
    label: { color: "#6B7280", fontSize: 9 },
    value: { fontSize: 10 },
    tableHeader: {
      flexDirection: "row",
      backgroundColor: "#F3F4F6",
      borderTopLeftRadius: 6,
      borderTopRightRadius: 6,
      paddingVertical: 6,
      paddingHorizontal: 6,
      fontSize: 9,
      fontWeight: 700,
    },
    tableRow: {
      flexDirection: "row",
      borderBottomWidth: 1,
      borderBottomColor: "#E5E7EB",
      paddingVertical: 5,
      paddingHorizontal: 6,
    },
    colDate: { width: "14%" },
    colType: { width: "18%" },
    colRef: { width: "18%" },
    colDebit: { width: "16%", textAlign: "right" },
    colCredit: { width: "16%", textAlign: "right" },
    colBal: { width: "18%", textAlign: "right" },
    footer: { marginTop: 10, fontSize: 8, color: "#6B7280" },
  });

  const pages = chunkEntries(data.entries);

  return el(
    Document,
    null,
    ...pages.map((pageEntries, idx) => {
      const header = el(
        View,
        { style: styles.headerBar },
        el(Text, { style: styles.headerTitle }, "Party Statement"),
        el(
          Text,
          { style: styles.headerSub },
          `${data.business.name} • ${data.party.name} • ${formatDate(data.period.startDate)} to ${formatDate(
            data.period.endDate
          )}`
        )
      );

      const summary =
        idx === 0
          ? el(
              View,
              { style: [styles.section, styles.box] },
              el(Text, { style: styles.boxTitle }, "Summary"),
              el(
                View,
                { style: styles.row },
                el(
                  View,
                  null,
                  el(Text, { style: styles.label }, "Business"),
                  el(Text, { style: styles.value }, data.business.name),
                  el(Text, { style: styles.label }, buildFormattedAddress(data.business) || "-")
                ),
                el(
                  View,
                  null,
                  el(Text, { style: styles.label }, "Party"),
                  el(Text, { style: styles.value }, data.party.name),
                  el(
                    Text,
                    { style: styles.label },
                    formatAddress(
                      data.party.address,
                      data.party.city,
                      data.party.state,
                      data.party.postalCode
                    )
                  )
                )
              ),
              el(
                View,
                { style: [styles.row, { marginTop: 10 }] },
                el(
                  View,
                  null,
                  el(Text, { style: styles.label }, "Opening balance"),
                  el(Text, { style: styles.value }, formatAmount(data.openingBalance))
                ),
                el(
                  View,
                  null,
                  el(Text, { style: styles.label }, "Total debits"),
                  el(Text, { style: styles.value }, formatAmount(data.totals.debit))
                ),
                el(
                  View,
                  null,
                  el(Text, { style: styles.label }, "Total credits"),
                  el(Text, { style: styles.value }, formatAmount(data.totals.credit))
                ),
                el(
                  View,
                  null,
                  el(Text, { style: styles.label }, "Closing balance"),
                  el(Text, { style: styles.value }, formatAmount(data.closingBalance))
                )
              )
            )
          : null;

      const tableHeader = el(
        View,
        { style: styles.tableHeader },
        el(Text, { style: styles.colDate }, "Date"),
        el(Text, { style: styles.colType }, "Type"),
        el(Text, { style: styles.colRef }, "Reference"),
        el(Text, { style: styles.colDebit }, "Debit"),
        el(Text, { style: styles.colCredit }, "Credit"),
        el(Text, { style: styles.colBal }, "Balance")
      );

      const tableRows = pageEntries.map((e, i) => {
        const ref = e.referenceType
          ? `${e.referenceType}${e.referenceId != null ? `#${e.referenceId}` : ""}`
          : "-";

        return el(
          View,
          { key: i, style: styles.tableRow },
          el(Text, { style: styles.colDate }, formatDate(e.createdAt)),
          el(Text, { style: styles.colType }, e.entryType),
          el(Text, { style: styles.colRef }, ref),
          el(Text, { style: styles.colDebit }, e.debitAmount ? formatAmount(e.debitAmount) : "-"),
          el(
            Text,
            { style: styles.colCredit },
            e.creditAmount ? formatAmount(e.creditAmount) : "-"
          ),
          el(Text, { style: styles.colBal }, formatAmount(e.runningBalance))
        );
      });

      const table = el(View, { style: styles.section }, tableHeader, ...tableRows);

      const footer = el(
        Text,
        { style: styles.footer },
        `Generated at ${formatDate(new Date())} • Page ${idx + 1} of ${pages.length}`
      );

      return el(Page, { key: idx, size: "A4", style: styles.page }, header, summary, table, footer);
    })
  );
}

async function normalizePdfOutput(out: unknown): Promise<Uint8Array> {
  if (out instanceof Uint8Array) return out;
  if (out instanceof ArrayBuffer) return new Uint8Array(out);

  if (out && typeof (out as { arrayBuffer?: unknown }).arrayBuffer === "function") {
    const ab = await (out as { arrayBuffer: () => Promise<ArrayBuffer> }).arrayBuffer();
    return new Uint8Array(ab);
  }

  if (out && typeof (out as { getReader?: unknown }).getReader === "function") {
    const reader = (out as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;

    let done = false;
    while (!done) {
      const r = await reader.read();
      done = r.done;
      if (!done && r.value) {
        chunks.push(r.value);
        total += r.value.byteLength;
      }
    }

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }
    return merged;
  }

  if (out && typeof (out as { on?: unknown }).on === "function") {
    const chunks: Uint8Array[] = [];
    let total = 0;

    await new Promise<void>((resolve, reject) => {
      (out as NodeJS.ReadableStream).on("data", (chunk: Uint8Array) => {
        const u8 = chunk instanceof Uint8Array ? chunk : new Uint8Array(chunk);
        chunks.push(u8);
        total += u8.byteLength;
      });
      (out as NodeJS.ReadableStream).on("end", () => resolve());
      (out as NodeJS.ReadableStream).on("error", (err) => reject(err));
    });

    const merged = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      merged.set(c, offset);
      offset += c.byteLength;
    }

    return merged;
  }

  throw new Error("Unsupported PDF output type from renderer");
}

export async function renderPartyStatementPdf(data: PartyStatementPdfData): Promise<Uint8Array> {
  registerFontsOnce();

  const instance = pdf(
    React.createElement(StatementDocument, { data }) as unknown as React.ReactElement<DocumentProps>
  );
  const out = await instance.toBuffer();
  return normalizePdfOutput(out);
}

import type { DocumentProps } from "@react-pdf/renderer";
import { Document, Page, Text, View, pdf } from "@react-pdf/renderer";
import React from "react";
import { partyStatementPdfStyles as styles } from "../templates/pdf/party-statement/styles.js";
import { buildFormattedAddress } from "./format-address.js";
import { registerNotoSansForPdf } from "./pdf-fonts.js";

interface StatementPdfBusiness {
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
  entryDate: Date;
  entryType: string;
  referenceType?: string | null;
  documentNumber?: string | null;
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

function formatDate(value?: Date | null): string {
  if (!value) return "-";
  const yyyy = value.getFullYear();
  const mm = String(value.getMonth() + 1).padStart(2, "0");
  const dd = String(value.getDate()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy}`;
}

const ENTRY_LABELS: Record<string, string> = {
  OPENING_BALANCE: "Opening balance",
  INVOICE: "Invoice",
  PAYMENT: "Payment",
  CREDIT_NOTE: "Credit note",
};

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

  // A quiet period still needs its page: opening and closing balance.
  if (current.length || !chunks.length) chunks.push(current);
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

  const pages = chunkEntries(data.entries);

  return el(
    Document,
    null,
    ...pages.map((pageEntries, idx) => {
      const header = el(
        View,
        { style: styles.headerBar },
        el(Text, { style: styles.headerTitle }, "Party statement"),
        el(Text, { style: styles.headerSub }, `${data.business.name} · ${data.party.name}`),
        el(
          Text,
          { style: styles.headerSub },
          data.period.startDate.getFullYear() <= 1970
            ? `Up to ${formatDate(data.period.endDate)}`
            : `Period: ${formatDate(data.period.startDate)} to ${formatDate(data.period.endDate)}`
        )
      );

      const summary =
        idx === 0
          ? el(
              View,
              { style: styles.summaryCard },
              el(Text, { style: styles.summarySectionTitle }, "Account overview"),
              el(
                View,
                { style: styles.summaryTwoCol },
                el(
                  View,
                  { style: styles.entityCol },
                  el(Text, { style: styles.entityHeading }, "Business"),
                  el(Text, { style: styles.entityTitle }, data.business.name),
                  el(
                    Text,
                    { style: styles.entityDetail },
                    buildFormattedAddress(data.business) || "—"
                  )
                ),
                el(
                  View,
                  { style: [styles.entityCol, styles.entityColLast] },
                  el(Text, { style: styles.entityHeading }, "Party"),
                  el(Text, { style: styles.entityTitle }, data.party.name),
                  el(
                    Text,
                    { style: styles.entityDetail },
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
                { style: styles.metricsRow },
                el(
                  View,
                  { style: styles.metricBox },
                  el(Text, { style: styles.metricLabel }, "Opening"),
                  el(Text, { style: styles.metricValue }, formatAmount(data.openingBalance))
                ),
                el(
                  View,
                  { style: styles.metricBox },
                  el(Text, { style: styles.metricLabel }, "Debits"),
                  el(Text, { style: styles.metricValue }, formatAmount(data.totals.debit))
                ),
                el(
                  View,
                  { style: styles.metricBox },
                  el(Text, { style: styles.metricLabel }, "Credits"),
                  el(Text, { style: styles.metricValue }, formatAmount(data.totals.credit))
                ),
                el(
                  View,
                  { style: styles.metricBox },
                  el(Text, { style: styles.metricLabel }, "Closing"),
                  el(Text, { style: styles.metricValueEmphasis }, formatAmount(data.closingBalance))
                )
              )
            )
          : null;

      const tableHeader = el(
        View,
        { style: styles.tableHeader },
        el(Text, { style: [styles.headerCell, styles.colDate] }, "Date"),
        el(Text, { style: [styles.headerCell, styles.colType] }, "Type"),
        el(Text, { style: [styles.headerCell, styles.colRef] }, "Ref."),
        el(Text, { style: [styles.headerCell, styles.colDebit] }, "Debit"),
        el(Text, { style: [styles.headerCell, styles.colCredit] }, "Credit"),
        el(Text, { style: [styles.headerCell, styles.colBal] }, "Balance")
      );

      const tableRows = pageEntries.map((e, i) => {
        const rowStyle = i % 2 === 1 ? [styles.tableRow, styles.tableRowAlt] : styles.tableRow;

        return el(
          View,
          { key: i, style: rowStyle },
          el(Text, { style: [styles.cellText, styles.colDate] }, formatDate(e.entryDate)),
          el(
            Text,
            { style: [styles.cellText, styles.colType] },
            (ENTRY_LABELS[e.entryType] ?? e.entryType) +
              (e.referenceType?.endsWith("_VOID") ? " cancelled" : "")
          ),
          el(Text, { style: [styles.cellText, styles.colRef] }, e.documentNumber ?? "—"),
          el(
            Text,
            { style: [styles.cellNum, styles.colDebit] },
            e.debitAmount ? formatAmount(e.debitAmount) : "—"
          ),
          el(
            Text,
            { style: [styles.cellNum, styles.colCredit] },
            e.creditAmount ? formatAmount(e.creditAmount) : "—"
          ),
          el(Text, { style: [styles.cellNum, styles.colBal] }, formatAmount(e.runningBalance))
        );
      });

      const table = el(View, { style: styles.tableWrap }, tableHeader, ...tableRows);

      const footer = el(
        Text,
        { style: styles.footer },
        `Generated ${formatDate(new Date())} · Page ${idx + 1} of ${pages.length}`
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
  registerNotoSansForPdf();

  const instance = pdf(
    React.createElement(StatementDocument, { data }) as unknown as React.ReactElement<DocumentProps>
  );
  const out = await instance.toBuffer();
  return normalizePdfOutput(out);
}

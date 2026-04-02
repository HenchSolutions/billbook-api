/** Escape and join rows for CSV (RFC-style; suitable for Excel). */
export function rowsToCsv(headers: string[], rows: Record<string, string>[]): string {
  const esc = (v: string) => {
    const s = v ?? "";
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [headers.map(esc).join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => esc(row[h] ?? "")).join(","));
  }
  return lines.join("\r\n");
}

export function isoDateTime(v: Date | string | null | undefined): string {
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

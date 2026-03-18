/**
 * Financial year string from a calendar date and FY start month (1–12).
 * E.g. FY from April: date 2025-06 → "2025-2026"; date 2026-02 → "2025-2026".
 */
export function computeFinancialYear(invoiceDate: Date, fyStartMonth: number): string {
  const month = invoiceDate.getMonth() + 1;
  const year = invoiceDate.getFullYear();
  if (month >= fyStartMonth) {
    return `${year}-${year + 1}`;
  }
  return `${year - 1}-${year}`;
}

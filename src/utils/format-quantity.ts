/**
 * Format inventory quantity for user-facing text (emails, alert messages).
 * Whole numbers render without decimals (10 not 10.00); fractional quantities keep trimmed decimals.
 */
export function formatQuantityForDisplay(value: number): string {
  if (!Number.isFinite(value)) return "0";
  const n = Math.round(value * 100) / 100;
  if (Number.isInteger(n)) return String(Math.trunc(n));
  return String(n)
    .replace(/(\.\d*?)0+$/, "$1")
    .replace(/\.$/, "");
}

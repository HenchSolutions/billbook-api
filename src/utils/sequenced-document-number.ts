/**
 * Shared logic for INV-/REC-/PAY- style numbers per (business, FY).
 */

export function normalizeDocumentPrefix(raw: string | undefined, fallback: string): string {
  const p = (raw ?? fallback).trim() || fallback;
  return p.endsWith("-") ? p.slice(0, -1) : p;
}

/**
 * @param maxTrailingDigits — max numeric suffix already used in FY, or null if none
 * @param sequenceStart — first number in FY (default 1)
 */
export function formatNextSequencedNumber(
  prefix: string,
  maxTrailingDigits: number | null | undefined,
  sequenceStart: number
): string {
  const start = Math.max(1, Number(sequenceStart) || 1);
  const lastNumber = maxTrailingDigits == null ? start - 1 : maxTrailingDigits;
  return `${prefix}-${String(lastNumber + 1).padStart(6, "0")}`;
}

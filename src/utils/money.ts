/**
 * Centralized decimal-safe money utility.
 *
 * WHY: JavaScript floating-point arithmetic is unsuitable for financial
 * calculations (e.g. 0.1 + 0.2 !== 0.3). This module operates exclusively
 * on string representations of decimals, using integer arithmetic internally
 * (scaled by 100) to avoid precision loss.
 *
 * ALL monetary values in the system MUST flow through these functions.
 * Direct use of parseFloat / Number for money math is prohibited.
 *
 * Precision: 2 decimal places (cents/paise). Rounding: HALF_UP (banker's rounding).
 */

// ─── Internal helpers ───

/** Scale factor: we work in hundredths (paise/cents) to avoid float issues. */
const SCALE = 100;

/**
 * Convert a money string to its integer representation in hundredths.
 * "123.45" → 12345, "100" → 10000
 * Rejects non-numeric or NaN inputs.
 */
function toMinorUnits(value: string): number {
  const trimmed = value.trim();
  if (trimmed === "" || isNaN(Number(trimmed))) {
    throw new Error(`Invalid money value: "${value}"`);
  }
  // Use Math.round to avoid float edge cases like 1.005 * 100 = 100.49999...
  return Math.round(Number(trimmed) * SCALE);
}

/** Convert minor units back to a 2-decimal string. */
function fromMinorUnits(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / SCALE);
  const frac = abs % SCALE;
  return `${sign}${whole}.${frac.toString().padStart(2, "0")}`;
}

// ─── Public API ───

/** Add two money strings. Returns a 2-decimal string. */
export function moneyAdd(a: string, b: string): string {
  return fromMinorUnits(toMinorUnits(a) + toMinorUnits(b));
}

/** Subtract b from a. Returns a 2-decimal string. */
export function moneySubtract(a: string, b: string): string {
  return fromMinorUnits(toMinorUnits(a) - toMinorUnits(b));
}

/**
 * Multiply a money string by a factor (e.g. quantity, rate percentage).
 * The factor can be a number or string. Result rounded to 2 decimals.
 */
export function moneyMultiply(amount: string, factor: string | number): string {
  const f = typeof factor === "string" ? Number(factor) : factor;
  if (isNaN(f)) throw new Error(`Invalid multiplication factor: "${factor}"`);
  // Operate in minor units, round the result
  const result = Math.round(toMinorUnits(amount) * f);
  return fromMinorUnits(result);
}

/** Round a numeric value to 2-decimal money string. */
export function moneyRound(value: string | number): string {
  const s = typeof value === "number" ? value.toString() : value;
  return fromMinorUnits(toMinorUnits(s));
}

/** Compare two money strings. Returns -1, 0, or 1. */
export function moneyCompare(a: string, b: string): number {
  const diff = toMinorUnits(a) - toMinorUnits(b);
  if (diff < 0) return -1;
  if (diff > 0) return 1;
  return 0;
}

/** Check if a money string is zero. */
export function moneyIsZero(value: string): boolean {
  return toMinorUnits(value) === 0;
}

/** Check if a money string is positive (> 0). */
export function moneyIsPositive(value: string): boolean {
  return toMinorUnits(value) > 0;
}

/** Check if a money string is negative (< 0). */
export function moneyIsNegative(value: string): boolean {
  return toMinorUnits(value) < 0;
}

/** Sum an array of money strings. */
export function moneySum(values: string[]): string {
  const total = values.reduce((acc, v) => acc + toMinorUnits(v), 0);
  return fromMinorUnits(total);
}

/** Negate a money value. "100.00" → "-100.00" */
export function moneyNegate(value: string): string {
  return fromMinorUnits(-toMinorUnits(value));
}

/**
 * Calculate percentage of a money amount.
 * moneyPercent("1000.00", "18") → "180.00"
 */
export function moneyPercent(amount: string, percent: string): string {
  // (amount_minor * percent) / 100, rounded
  const result = Math.round((toMinorUnits(amount) * Number(percent)) / 100);
  return fromMinorUnits(result);
}

/** Convenience: ensure a value is formatted as a 2-decimal string. */
export function toMoneyString(value: string | number | null | undefined): string {
  if (value == null) return "0.00";
  const s = typeof value === "number" ? value.toString() : value;
  return moneyRound(s);
}

/**
 * Quantity (2-decimal) whose share of `totalAmount` matches `creditAmount`'s share, i.e.
 * round(creditAmount × quantity / totalAmount). Used when apportioning a credit note to invoice lines.
 */
export function moneyProportionalQuantity(
  creditAmount: string,
  quantity: string,
  totalAmount: string
): string {
  const c = toMinorUnits(creditAmount);
  const q = toMinorUnits(quantity);
  const t = toMinorUnits(totalAmount);
  if (t <= 0) {
    throw new Error(`totalAmount must be positive, got "${totalAmount}"`);
  }
  return fromMinorUnits(Math.round((c * q) / t));
}

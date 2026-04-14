/** Decimal-safe money as strings; amounts use integer hundredths internally. */

const SCALE = 100;

function toMinorUnits(value: string): number {
  const trimmed = value.trim();
  if (trimmed === "" || isNaN(Number(trimmed))) {
    throw new Error(`Invalid money value: "${value}"`);
  }
  return Math.round(Number(trimmed) * SCALE);
}

function fromMinorUnits(minor: number): string {
  const sign = minor < 0 ? "-" : "";
  const abs = Math.abs(minor);
  const whole = Math.floor(abs / SCALE);
  const frac = abs % SCALE;
  return `${sign}${whole}.${frac.toString().padStart(2, "0")}`;
}

export function moneyAdd(a: string, b: string): string {
  return fromMinorUnits(toMinorUnits(a) + toMinorUnits(b));
}

export function moneySubtract(a: string, b: string): string {
  return fromMinorUnits(toMinorUnits(a) - toMinorUnits(b));
}

export function moneyMultiply(amount: string, factor: string | number): string {
  const f = typeof factor === "string" ? Number(factor) : factor;
  if (isNaN(f)) throw new Error(`Invalid multiplication factor: "${factor}"`);
  const result = Math.round(toMinorUnits(amount) * f);
  return fromMinorUnits(result);
}

export function moneyRound(value: string | number): string {
  const s = typeof value === "number" ? value.toString() : value;
  return fromMinorUnits(toMinorUnits(s));
}

export function moneyCompare(a: string, b: string): number {
  const diff = toMinorUnits(a) - toMinorUnits(b);
  if (diff < 0) return -1;
  if (diff > 0) return 1;
  return 0;
}

export function moneyIsZero(value: string): boolean {
  return toMinorUnits(value) === 0;
}

export function moneyIsPositive(value: string): boolean {
  return toMinorUnits(value) > 0;
}

export function moneyIsNegative(value: string): boolean {
  return toMinorUnits(value) < 0;
}

export function moneySum(values: string[]): string {
  const total = values.reduce((acc, v) => acc + toMinorUnits(v), 0);
  return fromMinorUnits(total);
}

export function moneyNegate(value: string): string {
  return fromMinorUnits(-toMinorUnits(value));
}

export function moneyPercent(amount: string, percent: string): string {
  const result = Math.round((toMinorUnits(amount) * Number(percent)) / 100);
  return fromMinorUnits(result);
}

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

import type { ITaxBreakdown } from "../../types/index.js";
import type { ItemTaxSource } from "../../types/invoice-processing.types.js";
import {
  moneyAdd,
  moneyCompare,
  moneyIsZero,
  moneyMultiply,
  moneyPercent,
  moneySubtract,
  moneySum,
  toMoneyString,
} from "../../utils/money.js";

export function buildRateLabel(values: Array<string | null | undefined>): string {
  const rates = new Set<string>();
  for (const v of values) {
    const normalized = toMoneyString(v);
    if (normalized !== "0.00") rates.add(normalized);
  }
  if (rates.size === 0) return "0.00";
  if (rates.size === 1) return Array.from(rates)[0];
  return "Varies";
}

/**
 * GST: IGST only when both states known and differ; else CGST+SGST.
 * Inter-state: if igst_rate unset/0, use CGST%+SGST% as effective IGST.
 */
export function calculateInvoiceLineTax(
  lineAmount: string,
  business: { state: string | null },
  party: { state: string | null },
  item: ItemTaxSource
): ITaxBreakdown {
  if (item.is_taxable === false) {
    return {
      cgstRate: "0",
      sgstRate: "0",
      igstRate: "0",
      cgstAmount: "0.00",
      sgstAmount: "0.00",
      igstAmount: "0.00",
    };
  }

  const businessState = business.state?.trim();
  const partyState = party.state?.trim();
  const isInterState = !!(businessState && partyState && businessState !== partyState);

  if (!isInterState) {
    const cgstRate = toMoneyString(item.cgst_rate);
    const sgstRate = toMoneyString(item.sgst_rate);
    return {
      cgstRate,
      sgstRate,
      igstRate: "0",
      cgstAmount: moneyPercent(lineAmount, cgstRate),
      sgstAmount: moneyPercent(lineAmount, sgstRate),
      igstAmount: "0.00",
    };
  }
  let igstRate = toMoneyString(item.igst_rate);
  if (moneyIsZero(igstRate)) {
    igstRate = moneyAdd(toMoneyString(item.cgst_rate), toMoneyString(item.sgst_rate));
  }
  return {
    cgstRate: "0",
    sgstRate: "0",
    igstRate,
    cgstAmount: "0.00",
    sgstAmount: "0.00",
    igstAmount: moneyPercent(lineAmount, igstRate),
  };
}

export function sumInvoiceLineItemTax(lineItems: ReadonlyArray<{ tax: ITaxBreakdown }>) {
  const totalCgst = moneySum(lineItems.map((li) => li.tax.cgstAmount));
  const totalSgst = moneySum(lineItems.map((li) => li.tax.sgstAmount));
  const totalIgst = moneySum(lineItems.map((li) => li.tax.igstAmount));
  const totalTax = moneyAdd(moneyAdd(totalCgst, totalSgst), totalIgst);
  return { totalCgst, totalSgst, totalIgst, totalTax };
}

/**
 * Spreads the invoice-level discount (percent first, then flat ₹) over the lines in proportion to
 * their `lineTotal` and returns each line's taxable value after it. Flat amounts: the last line
 * takes the rounding remainder, so the values sum exactly to the invoice's net taxable amount.
 */
export function allocateInvoiceDiscount(
  lineTotals: ReadonlyArray<string>,
  discountPercent: string | null | undefined,
  discountAmount: string | null | undefined
): string[] {
  const pct = toMoneyString(discountPercent);
  const flat = toMoneyString(discountAmount);
  if (moneyIsZero(pct) && moneyIsZero(flat)) return lineTotals.map((t) => toMoneyString(t));

  const afterPercent = lineTotals.map((t) => moneySubtract(t, moneyPercent(t, pct)));
  const afterPercentTotal = moneySum(afterPercent);

  // A flat discount can't take the invoice below zero.
  const flatApplied = moneyCompare(flat, afterPercentTotal) > 0 ? afterPercentTotal : flat;
  let allocated = "0.00";
  return afterPercent.map((base, i) => {
    const share =
      i === afterPercent.length - 1
        ? moneySubtract(flatApplied, allocated)
        : moneyIsZero(afterPercentTotal)
          ? "0.00"
          : moneyMultiply(flatApplied, Number(base) / Number(afterPercentTotal));
    allocated = moneyAdd(allocated, share);
    return moneySubtract(base, share);
  });
}

/**
 * Applies the invoice-level discount to GST.
 *
 * Tax is charged on the discounted value, so each line's tax is recomputed from its own rates on its
 * share of the discounted amount (see `allocateInvoiceDiscount`). Header totals are the sum of the
 * returned line taxes, so the header and the line rows can never disagree. With no discount the
 * incoming line taxes are returned as-is.
 */
export function applyInvoiceDiscountToLineTax(
  lines: ReadonlyArray<{ lineTotal: string; tax: ITaxBreakdown }>,
  discountPercent: string | null | undefined,
  discountAmount: string | null | undefined
): {
  finalSubTotal: string;
  lineTaxes: ITaxBreakdown[];
  totalCgst: string;
  totalSgst: string;
  totalIgst: string;
  totalTax: string;
} {
  if (moneyIsZero(toMoneyString(discountPercent)) && moneyIsZero(toMoneyString(discountAmount))) {
    return {
      finalSubTotal: moneySum(lines.map((l) => l.lineTotal)),
      lineTaxes: lines.map((l) => l.tax),
      ...sumInvoiceLineItemTax(lines),
    };
  }

  const taxableValues = allocateInvoiceDiscount(
    lines.map((l) => l.lineTotal),
    discountPercent,
    discountAmount
  );
  const lineTaxes = lines.map(
    (l, i): ITaxBreakdown => ({
      ...l.tax,
      cgstAmount: moneyPercent(taxableValues[i], l.tax.cgstRate),
      sgstAmount: moneyPercent(taxableValues[i], l.tax.sgstRate),
      igstAmount: moneyPercent(taxableValues[i], l.tax.igstRate),
    })
  );

  return {
    finalSubTotal: moneySum(taxableValues),
    lineTaxes,
    ...sumInvoiceLineItemTax(lineTaxes.map((tax) => ({ tax }))),
  };
}

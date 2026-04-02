import type { ITaxBreakdown } from "../../interfaces/index.js";
import { moneyAdd, moneyPercent, moneySum, moneyIsZero, toMoneyString } from "../../utils/money.js";

export type ItemTaxSource = {
  is_taxable: boolean | null;
  cgst_rate: string | null;
  sgst_rate: string | null;
  igst_rate: string | null;
};

export function buildRateLabel(values: Array<string | null | undefined>): string {
  const rates = new Set<string>();
  for (const v of values) {
    const normalized = toMoneyString(v);
    if (normalized !== "0.00") rates.add(normalized);
  }
  if (rates.size === 0) return "0%";
  if (rates.size === 1) return `${Array.from(rates)[0]}%`;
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

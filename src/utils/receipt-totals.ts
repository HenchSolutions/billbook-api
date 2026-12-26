import { moneyAdd, moneySubtract, toMoneyString } from "./money.js";

/** Values as returned from DB / Drizzle (decimal columns, etc.). */
type MoneyInput = string | number | null | undefined;

/**
 * Sum of amounts tagged to invoices only (`receipt_allocations`), excluding
 * {@link openingBalanceSettlementAmount} on the receipt row.
 */
export function sumReceiptInvoiceAllocationAmounts(
  rows: ReadonlyArray<{ amount: MoneyInput }> | null | undefined
): string {
  let s = "0.00";
  for (const r of rows ?? []) {
    s = moneyAdd(s, toMoneyString(r.amount));
  }
  return s;
}

/**
 * Display totals for a receipt: `allocatedAmount` = invoice allocations + opening settlement tag;
 * `unallocatedAmount` = total − allocated. Matches list/detail/register APIs.
 */
export function receiptTaggedDisplayAmounts(input: {
  totalAmount: MoneyInput;
  invoiceAllocationsSum: MoneyInput;
  openingBalanceSettlementAmount?: MoneyInput;
  /** A cancelled receipt has nothing left to allocate. */
  cancelled?: boolean;
}): {
  totalAmount: string;
  openingBalanceSettlementAmount: string;
  allocatedAmount: string;
  unallocatedAmount: string;
} {
  const total = toMoneyString(input.totalAmount);
  const opening = toMoneyString(input.openingBalanceSettlementAmount ?? "0");
  const invoiceSum = toMoneyString(input.invoiceAllocationsSum);
  const allocatedAmount = moneyAdd(invoiceSum, opening);
  const unallocatedAmount = input.cancelled ? "0.00" : moneySubtract(total, allocatedAmount);
  return {
    totalAmount: total,
    openingBalanceSettlementAmount: opening,
    allocatedAmount,
    unallocatedAmount,
  };
}

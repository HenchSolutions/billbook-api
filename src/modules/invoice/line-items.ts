import { and, eq, inArray } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { items, stockEntries } from "../../db/schema/index.js";
import { ICreateInvoiceItem, IInvoiceLineItem } from "../../interfaces/index.js";
import { moneyMultiply, moneyPercent, moneySubtract, toMoneyString } from "../../utils/money.js";
import { calculateInvoiceLineTax } from "./tax.js";

export type StockEntryWithItemRow = {
  entryId: number;
  itemId: number;
  itemName: string;
  itemType: string;
  itemHsnCode: string | null;
  itemSacCode: string | null;
  itemIsTaxable: boolean | null;
  itemCgstRate: string | null;
  itemSgstRate: string | null;
  itemIgstRate: string | null;
  sellingPrice: string | null;
};

export async function buildLineItemsFromStockInput(
  businessId: number,
  business: { state: string | null },
  party: { state: string | null },
  invoiceItemsInput: ICreateInvoiceItem[]
): Promise<IInvoiceLineItem[]> {
  const stockEntryIds = [...new Set(invoiceItemsInput.map((i) => i.stockEntryId))];
  const stockEntryRows: StockEntryWithItemRow[] = stockEntryIds.length
    ? ((await db
        .select({
          entryId: stockEntries.id,
          itemId: items.id,
          itemName: items.name,
          itemType: items.type,
          itemHsnCode: items.hsn_code,
          itemSacCode: items.sac_code,
          itemIsTaxable: items.is_taxable,
          itemCgstRate: items.cgst_rate,
          itemSgstRate: items.sgst_rate,
          itemIgstRate: items.igst_rate,
          sellingPrice: stockEntries.selling_price,
        })
        .from(stockEntries)
        .innerJoin(items, eq(items.id, stockEntries.item_id))
        .where(
          and(
            eq(stockEntries.business_id, businessId),
            eq(items.business_id, businessId),
            eq(items.is_active, true),
            inArray(stockEntries.id, stockEntryIds)
          )
        )) as StockEntryWithItemRow[])
    : [];
  const stockEntryMap = new Map(stockEntryRows.map((r) => [r.entryId, r]));
  for (const id of stockEntryIds) {
    if (!stockEntryMap.has(id)) {
      throw new ApiError(404, `Stock entry ${id} not found`, { code: ErrorCode.NOT_FOUND });
    }
  }

  const lineItems: IInvoiceLineItem[] = [];
  for (const item of invoiceItemsInput) {
    const stockEntry = stockEntryMap.get(item.stockEntryId);
    const master = stockEntry
      ? {
          id: stockEntry.itemId,
          name: stockEntry.itemName,
          type: stockEntry.itemType,
          hsn_code: stockEntry.itemHsnCode,
          sac_code: stockEntry.itemSacCode,
          is_taxable: stockEntry.itemIsTaxable,
          cgst_rate: stockEntry.itemCgstRate,
          sgst_rate: stockEntry.itemSgstRate,
          igst_rate: stockEntry.itemIgstRate,
        }
      : null;
    if (!master) {
      throw new ApiError(404, `Stock entry ${item.stockEntryId} not found`, {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const lineUnitPrice = item.unitPrice ?? stockEntry?.sellingPrice ?? "0.00";

    const itemDiscountPct = item.discountPercent ?? "0";
    const grossAmount = moneyMultiply(lineUnitPrice, item.quantity);
    const discountFraction = moneySubtract("100.00", toMoneyString(itemDiscountPct));
    const lineTotal = moneyPercent(grossAmount, discountFraction);
    const itemDiscountAmount = moneySubtract(grossAmount, lineTotal);

    const tax = calculateInvoiceLineTax(lineTotal, business, party, master);

    lineItems.push({
      item: {
        id: master.id,
        name: master.name,
        hsn_code: master.hsn_code,
        sac_code: master.sac_code,
      },
      stockEntryId: item.stockEntryId,
      quantity: item.quantity,
      unitPrice: lineUnitPrice,
      discountPercent: itemDiscountPct,
      discountAmount: itemDiscountAmount,
      lineTotal,
      tax,
    });
  }
  return lineItems;
}

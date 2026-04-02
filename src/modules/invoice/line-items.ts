import { and, eq, inArray } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { items, stockEntries } from "../../db/schema/index.js";
import type {
  ICreateInvoiceItem,
  IPersistedInvoiceLineDraft,
  IInvoiceLineItem,
} from "../../interfaces/index.js";
import { moneyMultiply, moneyPercent, moneySubtract, toMoneyString } from "../../utils/money.js";
import { calculateInvoiceLineTax, type ItemTaxSource } from "./tax.js";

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
  const stockEntryIds = [
    ...new Set(
      invoiceItemsInput.map((i) => {
        if (i.stockEntryId == null) {
          throw new ApiError(400, "stockEntryId is required for sale invoice lines", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        return i.stockEntryId;
      })
    ),
  ];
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
    const sid = item.stockEntryId;
    if (sid == null) {
      throw new ApiError(400, "stockEntryId is required for sale invoice lines", {
        code: ErrorCode.BAD_REQUEST,
      });
    }
    const stockEntry = stockEntryMap.get(sid);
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
      throw new ApiError(404, `Stock entry ${sid} not found`, {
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
      stockEntryId: sid,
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

export function saleLineToPersisted(li: IInvoiceLineItem): IPersistedInvoiceLineDraft {
  return {
    itemId: li.item.id,
    stockEntryId: li.stockEntryId,
    lineDescription: null,
    lineHsnCode: null,
    lineSacCode: null,
    quantity: li.quantity,
    unitPrice: li.unitPrice,
    discountPercent: li.discountPercent,
    discountAmount: li.discountAmount,
    lineTotal: li.lineTotal,
    tax: li.tax,
  };
}

function hasManualTaxRates(line: ICreateInvoiceItem): boolean {
  return line.cgstRate !== undefined || line.sgstRate !== undefined || line.igstRate !== undefined;
}

/** Purchase lines have no item master; tax is manual rates or zero. */
function taxSourceForVendorPurchaseLine(line: ICreateInvoiceItem): ItemTaxSource {
  if (hasManualTaxRates(line)) {
    return {
      is_taxable: line.isTaxable !== false,
      cgst_rate: line.cgstRate ?? "0",
      sgst_rate: line.sgstRate ?? "0",
      igst_rate: line.igstRate ?? "0",
    };
  }
  return {
    is_taxable: line.isTaxable !== false,
    cgst_rate: "0",
    sgst_rate: "0",
    igst_rate: "0",
  };
}

/**
 * PURCHASE_INVOICE / PURCHASE_RETURN lines: vendor bill copy only.
 * No stock_entry / item master lookup and no inventory effects on finalize (see invoice service).
 * When linking purchases to stock is added, extend this and validation together.
 */
export function buildPurchaseLineItemsFromInput(
  _businessId: number,
  business: { state: string | null },
  party: { state: string | null },
  lines: ICreateInvoiceItem[]
): IPersistedInvoiceLineDraft[] {
  void _businessId;
  const result: IPersistedInvoiceLineDraft[] = [];

  for (const line of lines) {
    const nameTrim = line.itemName?.trim() ?? "";
    if (nameTrim.length === 0) {
      throw new ApiError(400, "Each purchase line needs itemName", {
        code: ErrorCode.BAD_REQUEST,
      });
    }
    if (line.unitPrice == null) {
      throw new ApiError(400, "Each purchase line needs unitPrice", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const itemDiscountPct = line.discountPercent ?? "0";
    const lineUnitPrice = toMoneyString(line.unitPrice);
    const grossAmount = moneyMultiply(lineUnitPrice, line.quantity);
    const discountFraction = moneySubtract("100.00", toMoneyString(itemDiscountPct));
    const lineTotal = moneyPercent(grossAmount, discountFraction);
    const itemDiscountAmount = moneySubtract(grossAmount, lineTotal);

    const tax = calculateInvoiceLineTax(
      lineTotal,
      business,
      party,
      taxSourceForVendorPurchaseLine(line)
    );

    const lineHsn = line.hsnCode?.trim() || null;
    const lineSac = line.sacCode?.trim() || null;

    result.push({
      itemId: null,
      stockEntryId: null,
      lineDescription: nameTrim,
      lineHsnCode: lineHsn,
      lineSacCode: lineSac,
      quantity: line.quantity,
      unitPrice: lineUnitPrice,
      discountPercent: itemDiscountPct,
      discountAmount: itemDiscountAmount,
      lineTotal,
      tax,
    });
  }

  return result;
}

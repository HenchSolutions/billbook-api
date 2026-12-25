import { and, eq, inArray, sql } from "drizzle-orm";
import {
  ApiError,
  ErrorCode,
  INVOICE_STATUS_FINAL,
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
} from "../../constants/index.js";
import { db } from "../../db/client.js";
import { invoices, invoiceItems, items } from "../../db/schema/index.js";
import type {
  ReturnInvoiceType,
  ReturnLineForValidation,
  SourceInvoiceType,
} from "../../types/invoice-processing.types.js";
import type { DrizzleTx } from "../../utils/base-repository.js";
import { moneyAdd, moneyCompare, moneySubtract, toMoneyString } from "../../utils/money.js";

async function sumFinalReturnQuantityForSourceLine(
  sourceInvoiceItemId: number,
  returnInvoiceType: ReturnInvoiceType,
  exec: DrizzleTx | typeof db
): Promise<string> {
  const [row] = await exec
    .select({
      t: sql<string>`coalesce(sum(cast(${invoiceItems.quantity} as numeric)), 0)::text`,
    })
    .from(invoiceItems)
    .innerJoin(invoices, eq(invoiceItems.invoice_id, invoices.id))
    .where(
      and(
        eq(invoiceItems.source_invoice_item_id, sourceInvoiceItemId),
        eq(invoices.invoice_type, returnInvoiceType),
        eq(invoices.status, INVOICE_STATUS_FINAL),
        eq(invoices.is_deleted, false)
      )
    );
  return toMoneyString(row?.t ?? "0");
}

/**
 * One query: finalized return qty already booked against each source invoice line id.
 */
export async function batchSumFinalReturnQuantityBySourceItemIds(
  sourceInvoiceItemIds: number[],
  returnInvoiceType: ReturnInvoiceType
): Promise<Map<number, string>> {
  const out = new Map<number, string>();
  for (const id of sourceInvoiceItemIds) {
    out.set(id, "0.00");
  }
  if (sourceInvoiceItemIds.length === 0) return out;

  const rows = await db
    .select({
      sourceItemId: invoiceItems.source_invoice_item_id,
      sumQty: sql<string>`coalesce(sum(cast(${invoiceItems.quantity} as numeric)), 0)::text`,
    })
    .from(invoiceItems)
    .innerJoin(invoices, eq(invoiceItems.invoice_id, invoices.id))
    .where(
      and(
        inArray(invoiceItems.source_invoice_item_id, sourceInvoiceItemIds),
        eq(invoices.invoice_type, returnInvoiceType),
        eq(invoices.status, INVOICE_STATUS_FINAL),
        eq(invoices.is_deleted, false)
      )
    )
    .groupBy(invoiceItems.source_invoice_item_id);

  for (const r of rows) {
    if (r.sourceItemId != null) {
      out.set(r.sourceItemId, toMoneyString(r.sumQty));
    }
  }
  return out;
}

/**
 * When a return document references a source invoice, cumulative return quantities
 * per original line cannot exceed that line's quantity (across all finalized returns of this return type).
 * Pass `tx` when finalizing: it locks the source invoice, so two returns can't both claim the same goods.
 */
export async function validateReturnAgainstSourceInvoice(opts: {
  businessId: number;
  partyId: number;
  sourceInvoiceId: number;
  expectedSourceType: SourceInvoiceType;
  returnInvoiceType: ReturnInvoiceType;
  lines: ReturnLineForValidation[];
  /** The return's value before GST. When given, it can't be more than the original bill charged. */
  subTotal?: string;
  tx?: DrizzleTx;
}): Promise<void> {
  const { businessId, partyId, sourceInvoiceId, expectedSourceType, returnInvoiceType, lines } =
    opts;
  const exec = opts.tx ?? db;

  const docNoun = expectedSourceType === INVOICE_TYPE_SALE_INVOICE ? "sale" : "purchase";

  const sourceQuery = exec
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.id, sourceInvoiceId),
        eq(invoices.business_id, businessId),
        eq(invoices.is_deleted, false)
      )
    );
  const [src] = await (opts.tx ? sourceQuery.for("update") : sourceQuery);
  if (!src) {
    throw new ApiError(404, `Source ${docNoun} invoice not found`, { code: ErrorCode.NOT_FOUND });
  }
  if (src.invoice_type !== expectedSourceType) {
    throw new ApiError(400, `sourceInvoiceId must reference a ${expectedSourceType}`, {
      code: ErrorCode.BAD_REQUEST,
    });
  }
  if (src.status !== INVOICE_STATUS_FINAL) {
    throw new ApiError(
      409,
      `Source ${docNoun} invoice must be finalized before creating a linked return`,
      {
        code: ErrorCode.CONFLICT,
      }
    );
  }
  if (src.party_id !== partyId) {
    throw new ApiError(400, `Return party must match the source ${docNoun} invoice party`, {
      code: ErrorCode.BAD_REQUEST,
    });
  }

  for (const li of lines) {
    if (li.sourceInvoiceItemId == null) {
      throw new ApiError(
        400,
        `When sourceInvoiceId is set, each line must include sourceInvoiceItemId (original ${docNoun} line id)`,
        { code: ErrorCode.BAD_REQUEST }
      );
    }
  }

  const sourceItemIds = [
    ...new Set(lines.map((l) => l.sourceInvoiceItemId).filter((x): x is number => x != null)),
  ];
  const sourceRows = await exec
    .select()
    .from(invoiceItems)
    .where(inArray(invoiceItems.id, sourceItemIds));

  const sourceById = new Map(sourceRows.map((r) => [r.id, r]));
  for (const sid of sourceItemIds) {
    const row = sourceById.get(sid);
    if (!row || row.invoice_id !== sourceInvoiceId) {
      throw new ApiError(
        400,
        `sourceInvoiceItemId ${sid} is not a line on the source ${docNoun} invoice`,
        { code: ErrorCode.BAD_REQUEST }
      );
    }
  }

  const returnQtyBySource = new Map<number, string>();
  for (const li of lines) {
    const sid = li.sourceInvoiceItemId as number;
    const prev = returnQtyBySource.get(sid) ?? "0.00";
    returnQtyBySource.set(sid, moneyAdd(prev, li.quantity));
  }

  for (const [sourceItemId, returnQty] of returnQtyBySource) {
    const srcLine = sourceById.get(sourceItemId);
    if (!srcLine) continue;
    const origQty = toMoneyString(srcLine.quantity);

    const priorReturned = await sumFinalReturnQuantityForSourceLine(
      sourceItemId,
      returnInvoiceType,
      exec
    );
    const totalAfter = moneyAdd(priorReturned, returnQty);
    if (moneyCompare(totalAfter, origQty) > 0) {
      const remaining = moneySubtract(origQty, priorReturned);
      throw new ApiError(
        400,
        `Return quantity exceeds remaining quantity for this ${docNoun} line (source invoice item ${sourceItemId})`,
        {
          code: ErrorCode.BAD_REQUEST,
          details: {
            sourceInvoiceItemId: sourceItemId,
            originalQuantity: origQty,
            alreadyReturned: priorReturned,
            thisReturn: returnQty,
            maxReturnable: remaining,
          },
        }
      );
    }
  }

  for (const li of lines) {
    const sid = li.sourceInvoiceItemId as number;
    const srcLine = sourceById.get(sid);
    if (!srcLine) continue;
    if (srcLine.stock_entry_id != null || li.stockEntryId != null) {
      if (srcLine.stock_entry_id !== li.stockEntryId) {
        throw new ApiError(
          400,
          `stockEntryId must match the source ${docNoun} line for sourceInvoiceItemId ${sid}`,
          { code: ErrorCode.BAD_REQUEST }
        );
      }
    }
  }

  if (opts.subTotal != null) {
    const [{ gross }] = await exec
      .select({ gross: sql<string>`coalesce(sum(${invoiceItems.line_total}), 0)::text` })
      .from(invoiceItems)
      .where(eq(invoiceItems.invoice_id, sourceInvoiceId));
    let charged = 0;
    for (const [sourceItemId, returnQty] of returnQtyBySource) {
      const line = sourceById.get(sourceItemId);
      if (!line) continue;
      charged += (Number(line.line_total) * Number(returnQty)) / Number(line.quantity);
    }
    // The bill's own discount came off every line, so it comes off the returned share too.
    if (Number(gross) > 0) charged *= Number(src.sub_total) / Number(gross);
    // ₹1 leaves room for paise rounding.
    if (Number(opts.subTotal) > charged + 1) {
      throw new ApiError(
        400,
        `The original bill charged ₹${charged.toFixed(2)} before GST for these goods, so the return can't be ₹${opts.subTotal}. Lower the price or add the bill's discount.`,
        { code: ErrorCode.BAD_REQUEST }
      );
    }
  }

  const catalogItemIds = [
    ...new Set(
      [...sourceById.values()].map((r) => r.item_id).filter((id): id is number => id != null)
    ),
  ];
  const typeByItemId = new Map<number, string>();
  if (catalogItemIds.length > 0) {
    const itemRows = await exec
      .select({ id: items.id, type: items.type })
      .from(items)
      .where(and(eq(items.business_id, businessId), inArray(items.id, catalogItemIds)));
    for (const r of itemRows) {
      typeByItemId.set(r.id, r.type);
    }
  }

  /**
   * Purchase return vs finalized purchase invoice: if the source line added inventory (STOCK catalog + batch),
   * the return line must carry the same `itemId` and `stockEntryId` so finalize can post PURCHASE_RETURN to stock_ledger.
   */
  if (
    returnInvoiceType === INVOICE_TYPE_PURCHASE_RETURN &&
    expectedSourceType === INVOICE_TYPE_PURCHASE_INVOICE
  ) {
    for (const li of lines) {
      if (li.sourceInvoiceItemId == null) continue;
      const srcLine = sourceById.get(li.sourceInvoiceItemId);
      if (!srcLine || srcLine.item_id == null) continue;

      const masterType = typeByItemId.get(srcLine.item_id);
      if (masterType !== "STOCK") continue;

      if (li.itemId == null || li.itemId !== srcLine.item_id) {
        throw new ApiError(
          400,
          "Purchase return lines that reference a stock item on the source purchase invoice must include itemId matching that catalog line so inventory can be reduced.",
          {
            code: ErrorCode.BAD_REQUEST,
            details: {
              sourceInvoiceItemId: li.sourceInvoiceItemId,
              expectedItemId: srcLine.item_id,
            },
          }
        );
      }

      if (srcLine.stock_entry_id != null) {
        if (li.stockEntryId == null || li.stockEntryId !== srcLine.stock_entry_id) {
          throw new ApiError(
            400,
            "Purchase return lines for stock items must include stockEntryId matching the source purchase batch.",
            {
              code: ErrorCode.BAD_REQUEST,
              details: {
                sourceInvoiceItemId: li.sourceInvoiceItemId,
                expectedStockEntryId: srcLine.stock_entry_id,
              },
            }
          );
        }
      }
    }
  }

  /**
   * Sale return vs finalized sale invoice: if the source line sold inventory (STOCK catalog + batch),
   * the return line must carry the same `itemId` and `stockEntryId` so finalize can post RETURN to stock_ledger.
   */
  if (
    returnInvoiceType === INVOICE_TYPE_SALE_RETURN &&
    expectedSourceType === INVOICE_TYPE_SALE_INVOICE
  ) {
    for (const li of lines) {
      if (li.sourceInvoiceItemId == null) continue;
      const srcLine = sourceById.get(li.sourceInvoiceItemId);
      if (!srcLine || srcLine.item_id == null) continue;

      const masterType = typeByItemId.get(srcLine.item_id);
      if (masterType !== "STOCK") continue;

      if (li.itemId == null || li.itemId !== srcLine.item_id) {
        throw new ApiError(
          400,
          "Sale return lines that reference a stock item on the source sale invoice must include itemId matching that catalog line so inventory can be restored.",
          {
            code: ErrorCode.BAD_REQUEST,
            details: {
              sourceInvoiceItemId: li.sourceInvoiceItemId,
              expectedItemId: srcLine.item_id,
            },
          }
        );
      }

      if (srcLine.stock_entry_id != null) {
        if (li.stockEntryId == null || li.stockEntryId !== srcLine.stock_entry_id) {
          throw new ApiError(
            400,
            "Sale return lines for stock items must include stockEntryId matching the source sale batch.",
            {
              code: ErrorCode.BAD_REQUEST,
              details: {
                sourceInvoiceItemId: li.sourceInvoiceItemId,
                expectedStockEntryId: srcLine.stock_entry_id,
              },
            }
          );
        }
      }
    }
  }
}

export async function validateSaleReturnAgainstSourceInvoice(opts: {
  businessId: number;
  partyId: number;
  sourceInvoiceId: number;
  lines: ReturnLineForValidation[];
  /** The return's value before GST. When given, it can't be more than the original bill charged. */
  subTotal?: string;
  tx?: DrizzleTx;
}): Promise<void> {
  return validateReturnAgainstSourceInvoice({
    ...opts,
    expectedSourceType: INVOICE_TYPE_SALE_INVOICE,
    returnInvoiceType: INVOICE_TYPE_SALE_RETURN,
  });
}

export async function validatePurchaseReturnAgainstSourceInvoice(opts: {
  businessId: number;
  partyId: number;
  sourceInvoiceId: number;
  lines: ReturnLineForValidation[];
  /** The return's value before GST. When given, it can't be more than the original bill charged. */
  subTotal?: string;
  tx?: DrizzleTx;
}): Promise<void> {
  return validateReturnAgainstSourceInvoice({
    ...opts,
    expectedSourceType: INVOICE_TYPE_PURCHASE_INVOICE,
    returnInvoiceType: INVOICE_TYPE_PURCHASE_RETURN,
  });
}

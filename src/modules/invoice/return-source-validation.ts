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
import { invoices, invoiceItems } from "../../db/schema/index.js";
import { moneyAdd, moneyCompare, moneySubtract, toMoneyString } from "../../utils/money.js";

export type ReturnLineForValidation = {
  quantity: string;
  stockEntryId: number | null;
  sourceInvoiceItemId: number | null;
};

type SourceInvoiceType = typeof INVOICE_TYPE_SALE_INVOICE | typeof INVOICE_TYPE_PURCHASE_INVOICE;
type ReturnInvoiceType = typeof INVOICE_TYPE_SALE_RETURN | typeof INVOICE_TYPE_PURCHASE_RETURN;

async function sumFinalReturnQuantityForSourceLine(
  sourceInvoiceItemId: number,
  returnInvoiceType: ReturnInvoiceType
): Promise<string> {
  const [row] = await db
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
 */
export async function validateReturnAgainstSourceInvoice(opts: {
  businessId: number;
  partyId: number;
  sourceInvoiceId: number;
  expectedSourceType: SourceInvoiceType;
  returnInvoiceType: ReturnInvoiceType;
  lines: ReturnLineForValidation[];
}): Promise<void> {
  const { businessId, partyId, sourceInvoiceId, expectedSourceType, returnInvoiceType, lines } =
    opts;

  const docNoun = expectedSourceType === INVOICE_TYPE_SALE_INVOICE ? "sale" : "purchase";

  const [src] = await db
    .select()
    .from(invoices)
    .where(
      and(
        eq(invoices.id, sourceInvoiceId),
        eq(invoices.business_id, businessId),
        eq(invoices.is_deleted, false)
      )
    );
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
  const sourceRows = await db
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
      returnInvoiceType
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
}

export async function validateSaleReturnAgainstSourceInvoice(opts: {
  businessId: number;
  partyId: number;
  sourceInvoiceId: number;
  lines: ReturnLineForValidation[];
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
}): Promise<void> {
  return validateReturnAgainstSourceInvoice({
    ...opts,
    expectedSourceType: INVOICE_TYPE_PURCHASE_INVOICE,
    returnInvoiceType: INVOICE_TYPE_PURCHASE_RETURN,
  });
}

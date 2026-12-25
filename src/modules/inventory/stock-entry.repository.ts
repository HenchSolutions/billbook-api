import { eq, and, sql, desc, inArray } from "drizzle-orm";
import type { StockEntrySource } from "../../constants/enums.js";
import { db } from "../../db/client.js";
import { categories, items, parties, stockEntries, stockLedger } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { itemSearchCondition } from "./item-search.js";

export class StockEntryRepository extends BaseRepository<typeof stockEntries> {
  constructor() {
    super(db, stockEntries, stockEntries.id);
  }

  async createStockEntry(
    data: {
      businessId: number;
      itemId: number;
      purchaseDate: string;
      quantity: string;
      sellingPrice?: string;
      purchasePrice?: string;
      supplierId?: number | null;
      createdBy?: number | null;
      createdIp?: string | null;
      /** Default ADD_STOCK (manual); PURCHASE_INVOICE when created from finalizing a purchase bill. */
      entrySource?: StockEntrySource;
    },
    tx?: DrizzleTx,
    options?: { skipLedger?: boolean }
  ) {
    const exec = this.executor(tx);
    const inserted = await exec
      .insert(stockEntries)
      .values({
        business_id: data.businessId,
        item_id: data.itemId,
        entry_source: data.entrySource ?? "ADD_STOCK",
        purchase_date: data.purchaseDate,
        quantity: data.quantity,
        selling_price: data.sellingPrice ?? null,
        purchase_price: data.purchasePrice ?? null,
        supplier_id: data.supplierId ?? null,
        is_active: true,
        created_by: data.createdBy ?? null,
        created_ip: data.createdIp ?? null,
      })
      .returning();
    const entry = inserted[0];
    if (!entry) throw new Error("Failed to create stock entry");

    if (!options?.skipLedger) {
      await exec.insert(stockLedger).values({
        business_id: data.businessId,
        item_id: data.itemId,
        movement_type: "PURCHASE",
        quantity: data.quantity,
        reference_id: entry.id,
        reference_type: "STOCK_ENTRY",
      });
    }

    return entry;
  }

  async listByItem(itemId: number, businessId: number, limit = 100) {
    return this.findMany({
      where: and(eq(stockEntries.item_id, itemId), eq(stockEntries.business_id, businessId)),
      limit,
      orderBy: { column: stockEntries.purchase_date, direction: "desc" },
    });
  }

  /**
   * Stock-wise list: each row is a stock entry (batch) with item and category details.
   * Includes both STOCK (inventory batches) and SERVICE (rate/price entries). Search: name, description, category, HSN, SAC. Supports filters and pagination.
   */
  async listByBusinessWithItemDetails(
    businessId: number,
    opts: {
      itemId?: number;
      categoryId?: number;
      search?: string;
      limit?: number;
      offset?: number;
    } = {}
  ) {
    const { itemId, categoryId, search, limit = 50, offset = 0 } = opts;
    const searchTerm = search != null && search.trim() !== "" ? search.trim() : null;
    const conditions = [
      eq(stockEntries.business_id, businessId),
      eq(items.is_active, true),
      ...(itemId != null ? [eq(stockEntries.item_id, itemId)] : []),
      ...(categoryId != null ? [eq(items.category_id, categoryId)] : []),
      ...(searchTerm != null ? [itemSearchCondition(searchTerm)] : []),
    ];
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);
    const limitClamped = Math.min(Math.max(1, limit), 200);
    const offsetClamped = Math.max(0, offset);

    const [countResult, rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(stockEntries)
        .innerJoin(
          items,
          and(eq(items.id, stockEntries.item_id), eq(items.business_id, businessId))
        )
        .leftJoin(categories, eq(items.category_id, categories.id))
        .where(where),
      db
        .select({
          id: stockEntries.id,
          businessId: stockEntries.business_id,
          itemId: stockEntries.item_id,
          itemBusinessId: items.business_id,
          itemName: items.name,
          hsnCode: items.hsn_code,
          sacCode: items.sac_code,
          isTaxable: items.is_taxable,
          taxType: items.tax_type,
          cgstRate: items.cgst_rate,
          sgstRate: items.sgst_rate,
          igstRate: items.igst_rate,
          otherTaxName: items.other_tax_name,
          otherTaxRate: items.other_tax_rate,
          itemType: items.type,
          unit: items.unit,
          itemDescription: items.description,
          categoryId: items.category_id,
          categoryName: categories.name,
          itemMinStockThreshold: items.min_stock_threshold,
          itemIsActive: items.is_active,
          itemCreatedAt: items.created_at,
          itemUpdatedAt: items.updated_at,
          entrySource: stockEntries.entry_source,
          purchaseDate: stockEntries.purchase_date,
          quantity: stockEntries.quantity,
          sellingPrice: stockEntries.selling_price,
          purchasePrice: stockEntries.purchase_price,
          supplierId: stockEntries.supplier_id,
          supplierName: parties.name,
          supplierIsActive: parties.is_active,
          createdAt: stockEntries.created_at,
          updatedAt: stockEntries.updated_at,
        })
        .from(stockEntries)
        .innerJoin(
          items,
          and(eq(items.id, stockEntries.item_id), eq(items.business_id, businessId))
        )
        .leftJoin(categories, eq(items.category_id, categories.id))
        .leftJoin(
          parties,
          and(eq(parties.id, stockEntries.supplier_id), eq(parties.business_id, businessId))
        )
        .where(where)
        .orderBy(desc(stockEntries.created_at))
        .limit(limitClamped)
        .offset(offsetClamped),
    ]);

    const total = countResult[0]?.count ?? 0;
    const entryIds = rows.map((r) => r.id);
    const [adjustmentTotals, ledgerNet] =
      entryIds.length > 0
        ? await Promise.all([
            this.getAdjustmentTotalsByEntryIds(entryIds, businessId),
            this.getLedgerNetQuantityByEntryIds(entryIds, businessId),
          ])
        : [new Map<number, string>(), new Map<number, string>()];

    return {
      entries: rows.map((r) => {
        const itemType = r.itemType ?? "STOCK";
        const isService = itemType === "SERVICE";
        const qtyPurchased = String(r.quantity);
        const qtyAdjusted = adjustmentTotals.get(r.id) ?? "0";
        const actualQty = ledgerNet.get(r.id) ?? "0";
        const qtySold = (
          parseFloat(qtyPurchased) +
          parseFloat(qtyAdjusted) -
          parseFloat(actualQty)
        ).toFixed(2);
        return {
          id: r.id,
          businessId: r.businessId,
          itemId: r.itemId,
          entrySource: r.entrySource,
          itemBusinessId: r.itemBusinessId,
          itemName: r.itemName,
          hsnCode: r.hsnCode,
          sacCode: r.sacCode,
          isTaxable: r.isTaxable,
          taxType: r.taxType,
          cgstRate: r.cgstRate,
          sgstRate: r.sgstRate,
          igstRate: r.igstRate,
          otherTaxName: r.otherTaxName,
          otherTaxRate: r.otherTaxRate,
          itemType,
          unit: r.unit,
          itemDescription: r.itemDescription,
          categoryId: r.categoryId,
          categoryName: r.categoryName,
          itemMinStockThreshold: r.itemMinStockThreshold,
          itemIsActive: r.itemIsActive,
          itemCreatedAt: r.itemCreatedAt,
          itemUpdatedAt: r.itemUpdatedAt,
          purchaseDate: r.purchaseDate,
          quantity: r.quantity,
          sellingPrice: r.sellingPrice,
          purchasePrice: r.purchasePrice,
          supplierId: r.supplierId,
          supplierName: r.supplierName,
          supplierIsActive: r.supplierIsActive ?? null,
          quantityPurchased: isService ? null : qtyPurchased,
          quantityAdjusted: isService ? null : qtyAdjusted,
          quantitySold: isService ? null : qtySold,
          actualQuantity: isService ? null : actualQty,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      }),
      total,
    };
  }

  /**
   * Net adjustment quantity per stock entry (ADJUSTMENT + reference_type STOCK_ENTRY).
   */
  async getAdjustmentTotalsByEntryIds(
    entryIds: number[],
    businessId: number
  ): Promise<Map<number, string>> {
    if (entryIds.length === 0) return new Map();
    const rows = await db
      .select({
        referenceId: stockLedger.reference_id,
        total: sql<string>`coalesce(sum(${stockLedger.quantity})::decimal(15,2), 0)::text`,
      })
      .from(stockLedger)
      .where(
        and(
          eq(stockLedger.business_id, businessId),
          eq(stockLedger.movement_type, "ADJUSTMENT"),
          eq(stockLedger.reference_type, "STOCK_ENTRY"),
          inArray(stockLedger.reference_id, entryIds)
        )
      )
      .groupBy(stockLedger.reference_id);
    const map = new Map<number, string>();
    for (const r of rows) {
      if (r.referenceId != null) map.set(r.referenceId, r.total);
    }
    return map;
  }

  /**
   * Single source of truth for on-hand quantity in a batch: SUM(stock_ledger.quantity)
   * for reference_type STOCK_ENTRY (PURCHASE, ADJUSTMENT, SALE, RETURN, PURCHASE_RETURN, …).
   */
  async getLedgerNetQuantityByEntryIds(
    entryIds: number[],
    businessId: number
  ): Promise<Map<number, string>> {
    if (entryIds.length === 0) return new Map();
    const rows = await db
      .select({
        referenceId: stockLedger.reference_id,
        total: sql<string>`coalesce(sum(${stockLedger.quantity})::decimal(15,2), 0)::text`,
      })
      .from(stockLedger)
      .where(
        and(
          eq(stockLedger.business_id, businessId),
          eq(stockLedger.reference_type, "STOCK_ENTRY"),
          inArray(stockLedger.reference_id, entryIds)
        )
      )
      .groupBy(stockLedger.reference_id);
    const map = new Map<number, string>();
    for (const r of rows) {
      if (r.referenceId != null) map.set(r.referenceId, r.total);
    }
    return map;
  }

  /** Locks the batch (as billing does), so a sale and an adjustment can't both take the last units. */
  async lockAndGetQuantity(entryId: number, businessId: number, tx: DrizzleTx): Promise<string> {
    await tx
      .select({ id: stockEntries.id })
      .from(stockEntries)
      .where(and(eq(stockEntries.id, entryId), eq(stockEntries.business_id, businessId)))
      .for("update");
    const [row] = await tx
      .select({
        total: sql<string>`coalesce(sum(${stockLedger.quantity}), 0)::decimal(15,2)::text`,
      })
      .from(stockLedger)
      .where(
        and(
          eq(stockLedger.business_id, businessId),
          eq(stockLedger.reference_type, "STOCK_ENTRY"),
          eq(stockLedger.reference_id, entryId)
        )
      );
    return row.total;
  }

  async getByIdAndBusiness(id: number, businessId: number) {
    return this.findOne([eq(stockEntries.id, id), eq(stockEntries.business_id, businessId)]);
  }

  async updateByIdAndBusiness(
    id: number,
    businessId: number,
    updates: {
      purchaseDate: string;
      sellingPrice: string | null;
      purchasePrice: string | null;
      supplierId: number | null;
    },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .update(stockEntries)
      .set({
        purchase_date: updates.purchaseDate,
        selling_price: updates.sellingPrice,
        purchase_price: updates.purchasePrice,
        supplier_id: updates.supplierId,
        updated_at: new Date(),
      })
      .where(and(eq(stockEntries.id, id), eq(stockEntries.business_id, businessId)))
      .returning();

    return result[0] ?? null;
  }
}

export const stockEntryRepository = new StockEntryRepository();

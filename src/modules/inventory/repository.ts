import { eq, and, sql, ilike, inArray, desc } from "drizzle-orm";
import { db } from "../../db/client.js";
import { categories, items, stockEntries, stockLedger } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";

export class ItemRepository extends BaseRepository<typeof items> {
  constructor() {
    super(db, items, items.id);
  }

  protected defaultScope() {
    return eq(items.is_deleted, false);
  }

  async createItem(
    data: {
      businessId: number;
      name: string;
      type: string;
      hsnCode?: string;
      sacCode?: string;
      categoryId?: number | null;
      unit?: string;
      description?: string;
      isTaxable?: boolean;
      taxType?: string;
      cgstRate?: string;
      sgstRate?: string;
      igstRate?: string;
      otherTaxName?: string;
      otherTaxRate?: string;
      minStockThreshold?: string | null;
    },
    tx?: DrizzleTx
  ) {
    return this.create(
      {
        business_id: data.businessId,
        name: data.name,
        type: data.type,
        hsn_code: data.hsnCode,
        sac_code: data.sacCode,
        category_id: data.categoryId ?? null,
        unit: data.unit || "nos",
        description: data.description,
        is_taxable: data.isTaxable ?? true,
        tax_type: data.taxType ?? "GST",
        cgst_rate: data.cgstRate ?? "0",
        sgst_rate: data.sgstRate ?? "0",
        igst_rate: data.igstRate ?? "0",
        other_tax_name: data.otherTaxName ?? null,
        other_tax_rate: data.otherTaxRate ?? "0",
        min_stock_threshold: data.minStockThreshold ?? null,
        is_deleted: false,
      },
      tx
    );
  }

  async getItemByIdAndBusiness(id: number, businessId: number) {
    return this.findOne([eq(items.id, id), eq(items.business_id, businessId)]);
  }

  /** List items with optional category filter and name search. Paginated; uses indexes for efficiency. */
  async getItemsByBusiness(
    businessId: number,
    opts: { categoryId?: number; search?: string; limit?: number; offset?: number } = {}
  ) {
    const { categoryId, search, limit = 50, offset = 0 } = opts;
    const conditions = [
      eq(items.business_id, businessId),
      eq(items.is_deleted, false),
      ...(categoryId != null ? [eq(items.category_id, categoryId)] : []),
      ...(search != null && search.trim() !== "" ? [ilike(items.name, `%${search.trim()}%`)] : []),
    ];
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);

    const limitClamped = Math.min(Math.max(1, limit), 200);
    const offsetClamped = Math.max(0, offset);

    const [rows, countResult] = await Promise.all([
      db
        .select({
          item: items,
          categoryName: categories.name,
        })
        .from(items)
        .leftJoin(categories, eq(items.category_id, categories.id))
        .where(where)
        .orderBy(items.name)
        .limit(limitClamped)
        .offset(offsetClamped),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(items)
        .where(where),
    ]);

    return {
      items: rows.map((r) => ({ ...r.item, categoryName: r.categoryName })),
      total: countResult[0]?.count ?? 0,
    };
  }

  async deleteItem(id: number, tx?: DrizzleTx) {
    return this.update(
      id,
      { is_deleted: true, deleted_at: new Date(), updated_at: new Date() },
      tx
    );
  }

  async getCurrentStock(itemId: number): Promise<number> {
    const result = await db
      .select({
        totalQuantity: sql`COALESCE(SUM(CAST(${stockLedger.quantity} AS numeric)), 0)`,
      })
      .from(stockLedger)
      .where(eq(stockLedger.item_id, itemId));

    return Number(result[0]?.totalQuantity || 0);
  }

  /**
   * Stock list with search, category filter, pagination, and summary.
   * Only STOCK type items. Summary (totalStockValue, lowStockCount) is over all matching items; list is paginated.
   * Uses latest selling_price from stock_entries for valuation.
   */
  async getStockListWithSummary(
    businessId: number,
    opts: { categoryId?: number; search?: string; limit?: number; offset?: number } = {}
  ) {
    const { categoryId, search, limit = 50, offset = 0 } = opts;
    const conditions = [
      eq(items.business_id, businessId),
      eq(items.is_deleted, false),
      eq(items.type, "STOCK"),
      ...(categoryId != null ? [eq(items.category_id, categoryId)] : []),
      ...(search != null && search.trim() !== "" ? [ilike(items.name, `%${search.trim()}%`)] : []),
    ];
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);
    const limitClamped = Math.min(Math.max(1, limit), 200);
    const offsetClamped = Math.max(0, offset);

    const [countResult, allMatchingIds, pageRows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(items)
        .where(where),
      db.select({ id: items.id }).from(items).where(where),
      db
        .select({
          id: items.id,
          name: items.name,
          unit: items.unit,
          category_id: items.category_id,
          min_stock_threshold: items.min_stock_threshold,
          categoryName: categories.name,
        })
        .from(items)
        .leftJoin(categories, eq(items.category_id, categories.id))
        .where(where)
        .orderBy(items.name)
        .limit(limitClamped)
        .offset(offsetClamped),
    ]);
    const total = countResult[0]?.count ?? 0;
    const allIds = allMatchingIds.map((r) => r.id);
    if (allIds.length === 0) {
      return {
        items: [],
        total: 0,
        lowStockCount: 0,
        totalStockValue: "0.00",
      };
    }

    const [ledgerRows, latestPricesRows, allItemThresholds, entryCountRows] = await Promise.all([
      db
        .select({
          item_id: stockLedger.item_id,
          movement_type: stockLedger.movement_type,
          sum_qty: sql<string>`SUM(CAST(${stockLedger.quantity} AS numeric))`.as("sum_qty"),
        })
        .from(stockLedger)
        .where(and(eq(stockLedger.business_id, businessId), inArray(stockLedger.item_id, allIds)))
        .groupBy(stockLedger.item_id, stockLedger.movement_type),
      db
        .select({
          item_id: stockEntries.item_id,
          selling_price: stockEntries.selling_price,
        })
        .from(stockEntries)
        .where(and(eq(stockEntries.business_id, businessId), inArray(stockEntries.item_id, allIds)))
        .orderBy(stockEntries.item_id, desc(stockEntries.created_at)),
      db
        .select({ id: items.id, min_stock_threshold: items.min_stock_threshold })
        .from(items)
        .where(inArray(items.id, allIds)),
      db
        .select({
          item_id: stockEntries.item_id,
          count: sql<number>`COUNT(*)::int`.as("count"),
        })
        .from(stockEntries)
        .where(and(eq(stockEntries.business_id, businessId), inArray(stockEntries.item_id, allIds)))
        .groupBy(stockEntries.item_id),
    ]);

    const byItem = new Map<number, { purchased: number; adjusted: number; sold: number }>();
    for (const row of ledgerRows) {
      const v = byItem.get(row.item_id) ?? { purchased: 0, adjusted: 0, sold: 0 };
      if (!byItem.has(row.item_id)) byItem.set(row.item_id, v);
      const sum = Number(row.sum_qty ?? 0);
      if (row.movement_type === "PURCHASE") v.purchased += sum;
      else if (row.movement_type === "ADJUSTMENT") v.adjusted += sum;
      else if (row.movement_type === "SALE") v.sold += sum;
    }
    const priceByItem = new Map<number, string | null>();
    for (const row of latestPricesRows) {
      if (!priceByItem.has(row.item_id)) priceByItem.set(row.item_id, row.selling_price);
    }
    const thresholdByItem = new Map<number, string | null>();
    for (const r of allItemThresholds) {
      thresholdByItem.set(r.id, r.min_stock_threshold);
    }
    const stockEntriesCountByItem = new Map<number, number>();
    for (const row of entryCountRows) {
      stockEntriesCountByItem.set(row.item_id, row.count ?? 0);
    }

    let lowStockCount = 0;
    let totalStockValueNum = 0;
    for (const id of allIds) {
      const q = byItem.get(id) ?? { purchased: 0, adjusted: 0, sold: 0 };
      const actual = q.purchased + q.adjusted + q.sold;
      const price = priceByItem.get(id) ?? null;
      if (price != null && actual > 0) totalStockValueNum += actual * parseFloat(price);
      const threshold = thresholdByItem.get(id) ?? null;
      if (threshold != null && actual < parseFloat(threshold)) lowStockCount++;
    }

    const itemsWithQty: Array<{
      id: number;
      name: string;
      unit: string;
      categoryId: number | null;
      categoryName: string | null;
      minStockThreshold: string | null;
      quantityPurchased: string;
      quantityAdjusted: string;
      quantitySold: string;
      actualQuantity: string;
      stockValue: string | null;
      isLowStock: boolean;
      /** Number of stock entries (purchases) that contribute to this item's quantity. Helps UI show e.g. "100 from 2 batches". */
      stockEntriesCount: number;
    }> = [];
    for (const r of pageRows) {
      const q = byItem.get(r.id) ?? { purchased: 0, adjusted: 0, sold: 0 };
      const actual = q.purchased + q.adjusted + q.sold;
      const price = priceByItem.get(r.id) ?? null;
      const stockValue =
        price != null && actual > 0 ? (actual * parseFloat(price)).toFixed(2) : null;
      const threshold = r.min_stock_threshold != null ? parseFloat(r.min_stock_threshold) : null;
      const isLow = threshold != null && actual < threshold;
      itemsWithQty.push({
        id: r.id,
        name: r.name,
        unit: r.unit,
        categoryId: r.category_id,
        categoryName: r.categoryName,
        minStockThreshold: r.min_stock_threshold,
        quantityPurchased: q.purchased.toFixed(2),
        quantityAdjusted: q.adjusted.toFixed(2),
        quantitySold: Math.abs(q.sold).toFixed(2),
        actualQuantity: actual.toFixed(2),
        stockValue,
        isLowStock: isLow,
        stockEntriesCount: stockEntriesCountByItem.get(r.id) ?? 0,
      });
    }

    return {
      items: itemsWithQty,
      total,
      lowStockCount,
      totalStockValue: totalStockValueNum.toFixed(2),
    };
  }

  /** Low stock count and total stock value for filtered STOCK items (same filters as getStockListWithSummary). */
  async getStockSummaryOnly(
    businessId: number,
    opts: { categoryId?: number; search?: string } = {}
  ) {
    const { categoryId, search } = opts;
    const conditions = [
      eq(items.business_id, businessId),
      eq(items.is_deleted, false),
      eq(items.type, "STOCK"),
      ...(categoryId != null ? [eq(items.category_id, categoryId)] : []),
      ...(search != null && search.trim() !== "" ? [ilike(items.name, `%${search.trim()}%`)] : []),
    ];
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);
    const allIds = await db.select({ id: items.id }).from(items).where(where);
    const itemIds = allIds.map((r) => r.id);
    if (itemIds.length === 0) {
      return { lowStockCount: 0, totalStockValue: "0.00" };
    }

    const [ledgerRows, latestPricesRows] = await Promise.all([
      db
        .select({
          item_id: stockLedger.item_id,
          movement_type: stockLedger.movement_type,
          sum_qty: sql<string>`SUM(CAST(${stockLedger.quantity} AS numeric))`.as("sum_qty"),
        })
        .from(stockLedger)
        .where(and(eq(stockLedger.business_id, businessId), inArray(stockLedger.item_id, itemIds)))
        .groupBy(stockLedger.item_id, stockLedger.movement_type),
      db
        .select({
          item_id: stockEntries.item_id,
          selling_price: stockEntries.selling_price,
        })
        .from(stockEntries)
        .where(
          and(eq(stockEntries.business_id, businessId), inArray(stockEntries.item_id, itemIds))
        )
        .orderBy(stockEntries.item_id, desc(stockEntries.created_at)),
    ]);

    const byItem = new Map<number, { purchased: number; adjusted: number; sold: number }>();
    for (const row of ledgerRows) {
      const v = byItem.get(row.item_id) ?? { purchased: 0, adjusted: 0, sold: 0 };
      if (!byItem.has(row.item_id)) byItem.set(row.item_id, v);
      const sum = Number(row.sum_qty ?? 0);
      if (row.movement_type === "PURCHASE") v.purchased += sum;
      else if (row.movement_type === "ADJUSTMENT") v.adjusted += sum;
      else if (row.movement_type === "SALE") v.sold += sum;
    }
    const priceByItem = new Map<number, string | null>();
    for (const row of latestPricesRows) {
      if (!priceByItem.has(row.item_id)) priceByItem.set(row.item_id, row.selling_price);
    }

    let lowStockCount = 0;
    let totalStockValueNum = 0;
    const itemRows = await db
      .select({ id: items.id, min_stock_threshold: items.min_stock_threshold })
      .from(items)
      .where(inArray(items.id, itemIds));
    for (const r of itemRows) {
      const q = byItem.get(r.id) ?? { purchased: 0, adjusted: 0, sold: 0 };
      const actual = q.purchased + q.adjusted + q.sold;
      const price = priceByItem.get(r.id) ?? null;
      if (price != null && actual > 0) totalStockValueNum += actual * parseFloat(price);
      const threshold = r.min_stock_threshold != null ? parseFloat(r.min_stock_threshold) : null;
      if (threshold != null && actual < threshold) lowStockCount++;
    }
    return { lowStockCount, totalStockValue: totalStockValueNum.toFixed(2) };
  }

  async recordStockMovement(
    data: {
      businessId: number;
      itemId: number;
      movementType: string;
      quantity: string;
      referenceId?: number;
      referenceType?: string;
      notes?: string;
      createdBy?: number;
    },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .insert(stockLedger)
      .values({
        business_id: data.businessId,
        item_id: data.itemId,
        movement_type: data.movementType,
        quantity: data.quantity,
        reference_id: data.referenceId,
        reference_type: data.referenceType,
        notes: data.notes,
        created_by: data.createdBy,
      })
      .returning();

    return result[0];
  }

  async getStockLedger(itemId: number, limit: number = 100) {
    return db
      .select()
      .from(stockLedger)
      .where(eq(stockLedger.item_id, itemId))
      .orderBy(sql`${stockLedger.created_at} DESC`)
      .limit(limit);
  }
}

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
    },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const inserted = await exec
      .insert(stockEntries)
      .values({
        business_id: data.businessId,
        item_id: data.itemId,
        purchase_date: data.purchaseDate,
        quantity: data.quantity,
        selling_price: data.sellingPrice ?? null,
        purchase_price: data.purchasePrice ?? null,
        supplier_id: data.supplierId ?? null,
      })
      .returning();
    const entry = inserted[0];
    if (!entry) throw new Error("Failed to create stock entry");

    await exec.insert(stockLedger).values({
      business_id: data.businessId,
      item_id: data.itemId,
      movement_type: "PURCHASE",
      quantity: data.quantity,
      reference_id: entry.id,
      reference_type: "STOCK_ENTRY",
    });

    return entry;
  }

  async listByItem(itemId: number, businessId: number, limit = 100) {
    return this.findMany({
      where: and(eq(stockEntries.item_id, itemId), eq(stockEntries.business_id, businessId)),
      limit,
      orderBy: { column: stockEntries.purchase_date, direction: "desc" },
    });
  }

  async listByBusiness(businessId: number, limit = 200) {
    return this.findMany({
      where: eq(stockEntries.business_id, businessId),
      limit,
      orderBy: { column: stockEntries.created_at, direction: "desc" },
    });
  }

  /**
   * Stock-wise list: each row is a stock entry (batch) with item and category details.
   * Supports filters and pagination for the stock page to show "each stock" of items.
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
    const conditions = [
      eq(stockEntries.business_id, businessId),
      eq(items.is_deleted, false),
      eq(items.type, "STOCK"),
      ...(itemId != null ? [eq(stockEntries.item_id, itemId)] : []),
      ...(categoryId != null ? [eq(items.category_id, categoryId)] : []),
      ...(search != null && search.trim() !== "" ? [ilike(items.name, `%${search.trim()}%`)] : []),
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
        .where(where),
      db
        .select({
          id: stockEntries.id,
          businessId: stockEntries.business_id,
          itemId: stockEntries.item_id,
          itemName: items.name,
          unit: items.unit,
          categoryId: items.category_id,
          categoryName: categories.name,
          purchaseDate: stockEntries.purchase_date,
          quantity: stockEntries.quantity,
          sellingPrice: stockEntries.selling_price,
          purchasePrice: stockEntries.purchase_price,
          supplierId: stockEntries.supplier_id,
          createdAt: stockEntries.created_at,
          updatedAt: stockEntries.updated_at,
        })
        .from(stockEntries)
        .innerJoin(
          items,
          and(eq(items.id, stockEntries.item_id), eq(items.business_id, businessId))
        )
        .leftJoin(categories, eq(items.category_id, categories.id))
        .where(where)
        .orderBy(desc(stockEntries.created_at))
        .limit(limitClamped)
        .offset(offsetClamped),
    ]);

    const total = countResult[0]?.count ?? 0;
    const entryIds = rows.map((r) => r.id);
    const adjustmentTotals =
      entryIds.length > 0
        ? await this.getAdjustmentTotalsByEntryIds(entryIds)
        : new Map<number, string>();

    return {
      entries: rows.map((r) => {
        const qtyPurchased = String(r.quantity);
        const qtyAdjusted = adjustmentTotals.get(r.id) ?? "0";
        const qtySold = "0"; // Sales are not yet allocated to batches
        const actualQty = (
          parseFloat(qtyPurchased) +
          parseFloat(qtyAdjusted) -
          parseFloat(qtySold)
        ).toFixed(2);
        return {
          id: r.id,
          businessId: r.businessId,
          itemId: r.itemId,
          itemName: r.itemName,
          unit: r.unit,
          categoryId: r.categoryId,
          categoryName: r.categoryName,
          purchaseDate: r.purchaseDate,
          quantity: r.quantity,
          sellingPrice: r.sellingPrice,
          purchasePrice: r.purchasePrice,
          supplierId: r.supplierId,
          quantityPurchased: qtyPurchased,
          quantityAdjusted: qtyAdjusted,
          quantitySold: qtySold,
          actualQuantity: actualQty,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        };
      }),
      total,
    };
  }

  /**
   * Net adjustment quantity per stock entry (ledger: ADJUSTMENT + reference_type STOCK_ENTRY + reference_id = entry id).
   */
  async getAdjustmentTotalsByEntryIds(entryIds: number[]): Promise<Map<number, string>> {
    if (entryIds.length === 0) return new Map();
    const rows = await db
      .select({
        referenceId: stockLedger.reference_id,
        total: sql<string>`coalesce(sum(${stockLedger.quantity})::decimal(15,2), 0)::text`,
      })
      .from(stockLedger)
      .where(
        and(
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

  async getByIdAndBusiness(id: number, businessId: number) {
    return this.findOne([eq(stockEntries.id, id), eq(stockEntries.business_id, businessId)]);
  }
}

export class CategoryRepository extends BaseRepository<typeof categories> {
  constructor() {
    super(db, categories, categories.id);
  }

  async createCategory(data: { businessId: number; name: string }, tx?: DrizzleTx) {
    return this.create({ business_id: data.businessId, name: data.name.trim() }, tx);
  }

  async listByBusiness(businessId: number, limit = 500) {
    return this.findMany({
      where: eq(categories.business_id, businessId),
      limit,
      orderBy: { column: categories.name },
    });
  }

  async getByIdAndBusiness(id: number, businessId: number) {
    return this.findOne([eq(categories.id, id), eq(categories.business_id, businessId)]);
  }

  async findByNameAndBusiness(name: string, businessId: number) {
    return this.findOne([
      eq(categories.business_id, businessId),
      sql`LOWER(TRIM(${categories.name})) = LOWER(TRIM(${name}))`,
    ]);
  }
}

export const itemRepository = new ItemRepository();
export const categoryRepository = new CategoryRepository();
export const stockEntryRepository = new StockEntryRepository();

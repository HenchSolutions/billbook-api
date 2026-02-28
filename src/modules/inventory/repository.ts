import { eq, and, sql, ilike } from "drizzle-orm";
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
   * Stock report with breakdown: purchased (PURCHASE), adjusted (ADJUSTMENT), sold (SALE).
   * actualQuantity = quantityPurchased + quantityAdjusted - quantitySold.
   */
  async getStockByBusinessWithBreakdown(businessId: number) {
    const itemList = await db
      .select({
        id: items.id,
        name: items.name,
        type: items.type,
        unit: items.unit,
      })
      .from(items)
      .where(and(eq(items.business_id, businessId), eq(items.is_deleted, false)))
      .orderBy(items.name);

    const ledgerSums = await db
      .select({
        item_id: stockLedger.item_id,
        movement_type: stockLedger.movement_type,
        sum_qty: sql<string>`SUM(CAST(${stockLedger.quantity} AS numeric))`.as("sum_qty"),
      })
      .from(stockLedger)
      .where(eq(stockLedger.business_id, businessId))
      .groupBy(stockLedger.item_id, stockLedger.movement_type);

    const byItem = new Map<number, { purchased: number; adjusted: number; sold: number }>();
    for (const row of ledgerSums) {
      const key = row.item_id;
      const v = byItem.get(key) ?? { purchased: 0, adjusted: 0, sold: 0 };
      if (!byItem.has(key)) byItem.set(key, v);
      const sum = Number(row.sum_qty ?? 0);
      if (row.movement_type === "PURCHASE") v.purchased += sum;
      else if (row.movement_type === "ADJUSTMENT") v.adjusted += sum;
      else if (row.movement_type === "SALE") v.sold += sum;
    }

    return itemList.map((p) => {
      const q = byItem.get(p.id) ?? { purchased: 0, adjusted: 0, sold: 0 };
      const soldAbs = Math.abs(q.sold);
      const actual = q.purchased + q.adjusted + q.sold;
      return {
        id: p.id,
        name: p.name,
        type: p.type,
        unit: p.unit,
        quantityPurchased: q.purchased.toFixed(2),
        quantityAdjusted: q.adjusted.toFixed(2),
        quantitySold: soldAbs.toFixed(2),
        actualQuantity: actual.toFixed(2),
      };
    });
  }

  async getStockByBusiness(businessId: number) {
    return db
      .select({
        id: items.id,
        name: items.name,
        type: items.type,
        unit: items.unit,
        quantity: sql`COALESCE(SUM(CAST(${stockLedger.quantity} AS numeric)), 0)`,
      })
      .from(items)
      .leftJoin(
        stockLedger,
        and(eq(stockLedger.item_id, items.id), eq(stockLedger.business_id, businessId))
      )
      .where(and(eq(items.business_id, businessId), eq(items.is_deleted, false)))
      .groupBy(items.id, items.name, items.type, items.unit);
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

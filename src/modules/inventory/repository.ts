import { eq, and, or, sql, ilike, inArray, desc } from "drizzle-orm";
import { db } from "../../db/client.js";
import {
  categories,
  items,
  parties,
  stockEntries,
  stockLedger,
  units,
} from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { findPgDriverError } from "../../utils/map-db-error.js";
import { likePattern } from "../../utils/search.js";

/**
 * Build case-insensitive search condition across item name, description, category name, HSN, SAC.
 * Use when items is joined with categories (leftJoin). Pattern: %term% on each field.
 */
function itemSearchCondition(term: string) {
  const pattern = likePattern(term);
  return or(
    ilike(items.name, pattern),
    ilike(items.description, pattern),
    ilike(categories.name, pattern),
    ilike(items.hsn_code, pattern),
    ilike(items.sac_code, pattern)
  );
}

const ITEM_CODE_PREFIX = "ITM-";
const ITEM_CODE_PAD = 5;
const UQ_ITEMS_BUSINESS_ITEM_CODE = "uq_items_business_item_code";
const ITEM_CODE_RETRY_ATTEMPTS = 12;

export class ItemRepository extends BaseRepository<typeof items> {
  constructor() {
    super(db, items, items.id);
  }

  protected defaultScope() {
    return eq(items.is_active, true);
  }

  /**
   * Next item code for business (e.g. ITM-00002). Uses regex so only `ITM-<digits>` rows
   * count; includes inactive items so codes never reuse. Caller should retry on unique
   * violation to handle concurrent creates.
   */
  async getNextItemCode(businessId: number, tx?: DrizzleTx): Promise<string> {
    const executor = tx ?? db;
    const rows = await executor
      .select({
        maxNum: sql<number>`COALESCE(
          MAX((regexp_match(${items.item_code}, '^ITM-([0-9]+)$'))[1]::integer),
          0
        )`,
      })
      .from(items)
      .where(eq(items.business_id, businessId));
    const max = Number(rows[0]?.maxNum ?? 0);
    const next = (max + 1).toString().padStart(ITEM_CODE_PAD, "0");
    return `${ITEM_CODE_PREFIX}${next}`;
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
      createdBy?: number;
      updatedBy?: number;
      createdIp?: string;
      updatedIp?: string;
    },
    tx?: DrizzleTx
  ) {
    const payload = {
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
      is_active: true,
      created_by: data.createdBy ?? null,
      updated_by: data.updatedBy ?? null,
      created_ip: data.createdIp ?? null,
      updated_ip: data.updatedIp ?? null,
    };

    for (let attempt = 0; attempt < ITEM_CODE_RETRY_ATTEMPTS; attempt++) {
      const itemCode = await this.getNextItemCode(data.businessId, tx);
      try {
        return await this.create({ ...payload, item_code: itemCode }, tx);
      } catch (e) {
        const pg = findPgDriverError(e);
        const isCodeCollision =
          pg?.code === "23505" && pg?.constraint === UQ_ITEMS_BUSINESS_ITEM_CODE;
        if (isCodeCollision && attempt < ITEM_CODE_RETRY_ATTEMPTS - 1) {
          continue;
        }
        throw e;
      }
    }
    throw new Error("Could not allocate a unique item code after several attempts");
  }

  /** Get item by id and business. By default only active (is_active = true). Set includeInactive: true to fetch for update/GET single. */
  async getItemByIdAndBusiness(
    id: number,
    businessId: number,
    opts?: { includeInactive?: boolean }
  ) {
    if (opts?.includeInactive) {
      const rows = await db
        .select()
        .from(items)
        .where(and(eq(items.id, id), eq(items.business_id, businessId)))
        .limit(1);
      return rows[0];
    }
    return this.findOne([eq(items.id, id), eq(items.business_id, businessId)]);
  }

  /** Fetch multiple items by ids and business (e.g. for invoice line items). Single query to avoid N+1. */
  async getItemsByIdsAndBusiness(businessId: number, ids: number[]) {
    if (ids.length === 0) return [];
    return this.findMany({
      where: and(eq(items.business_id, businessId), inArray(items.id, ids)),
      limit: ids.length + 1,
    });
  }

  /** List items with optional category filter and search (name, description, category, HSN, SAC). activeOnly: false shows inactive items (item list). Paginated. */
  async getItemsByBusiness(
    businessId: number,
    opts: {
      categoryId?: number;
      search?: string;
      limit?: number;
      offset?: number;
      activeOnly?: boolean;
    } = {}
  ) {
    const { categoryId, search, limit = 50, offset = 0, activeOnly = true } = opts;
    const searchTerm = search != null && search.trim() !== "" ? search.trim() : null;
    const conditions = [
      eq(items.business_id, businessId),
      ...(activeOnly ? [eq(items.is_active, true)] : []),
      ...(categoryId != null ? [eq(items.category_id, categoryId)] : []),
      ...(searchTerm != null ? [itemSearchCondition(searchTerm)] : []),
    ];
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);

    const limitClamped = Math.min(Math.max(1, limit), 200);
    const offsetClamped = Math.max(0, offset);

    const countQuery =
      searchTerm != null
        ? db
            .select({ count: sql<number>`count(*)::int` })
            .from(items)
            .leftJoin(categories, eq(items.category_id, categories.id))
            .where(where)
        : db
            .select({ count: sql<number>`count(*)::int` })
            .from(items)
            .where(where);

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
      countQuery,
    ]);

    return {
      items: rows.map((r) => ({ ...r.item, categoryName: r.categoryName })),
      total: countResult[0]?.count ?? 0,
    };
  }

  /** Set active state. Inactive items are hidden from stock, invoices, etc.; only visible in item list. */
  async setItemActiveState(id: number, isActive: boolean, tx?: DrizzleTx) {
    return this.update(id, { is_active: isActive, updated_at: new Date() }, tx);
  }

  /** @deprecated Use update with isActive or setItemActiveState. Kept for API compatibility (DELETE = deactivate). */
  async deleteItem(id: number, tx?: DrizzleTx) {
    return this.setItemActiveState(id, false, tx);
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
   * Stock list with search (name, description, category, HSN, SAC), category filter, pagination, and summary.
   * Includes both STOCK and SERVICE items. STOCK: quantity/value from ledger; SERVICE: 0 quantity, entry count and rate from stock_entries.
   * Summary: stockValue (totalItems, totalQuantity, totalAmount, totalPurchasedValue), lowStock (totalItems, totalQuantity). List is paginated.
   */
  async getStockListWithSummary(
    businessId: number,
    opts: { categoryId?: number; search?: string; limit?: number; offset?: number } = {}
  ) {
    const { categoryId, search, limit = 50, offset = 0 } = opts;
    const searchTerm = search != null && search.trim() !== "" ? search.trim() : null;
    const conditions = [
      eq(items.business_id, businessId),
      eq(items.is_active, true),
      ...(categoryId != null ? [eq(items.category_id, categoryId)] : []),
      ...(searchTerm != null ? [itemSearchCondition(searchTerm)] : []),
    ];
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);
    const limitClamped = Math.min(Math.max(1, limit), 200);
    const offsetClamped = Math.max(0, offset);

    const withCategoryJoin = searchTerm != null;
    const countQ = withCategoryJoin
      ? db
          .select({ count: sql<number>`count(*)::int` })
          .from(items)
          .leftJoin(categories, eq(items.category_id, categories.id))
          .where(where)
      : db
          .select({ count: sql<number>`count(*)::int` })
          .from(items)
          .where(where);
    const allMatchingQ = withCategoryJoin
      ? db
          .select({ id: items.id, min_stock_threshold: items.min_stock_threshold })
          .from(items)
          .leftJoin(categories, eq(items.category_id, categories.id))
          .where(where)
      : db
          .select({ id: items.id, min_stock_threshold: items.min_stock_threshold })
          .from(items)
          .where(where);

    const [countResult, allMatchingItems, pageRows] = await Promise.all([
      countQ,
      allMatchingQ,
      db
        .select({
          id: items.id,
          business_id: items.business_id,
          item_code: items.item_code,
          name: items.name,
          hsn_code: items.hsn_code,
          sac_code: items.sac_code,
          is_taxable: items.is_taxable,
          tax_type: items.tax_type,
          cgst_rate: items.cgst_rate,
          sgst_rate: items.sgst_rate,
          igst_rate: items.igst_rate,
          other_tax_name: items.other_tax_name,
          other_tax_rate: items.other_tax_rate,
          type: items.type,
          unit: items.unit,
          description: items.description,
          category_id: items.category_id,
          min_stock_threshold: items.min_stock_threshold,
          is_active: items.is_active,
          created_at: items.created_at,
          updated_at: items.updated_at,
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
    const allIds = allMatchingItems.map((r) => r.id);
    if (allIds.length === 0) {
      return {
        items: [],
        total: 0,
        summary: {
          stockValue: {
            totalItems: 0,
            totalQuantity: "0.00",
            totalAmount: "0.00",
            totalPurchasedValue: "0.00",
          },
          lowStock: { totalItems: 0, totalQuantity: "0.00" },
        },
      };
    }

    const [ledgerRows, latestPricesRows, entryCountRows] = await Promise.all([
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
        .selectDistinctOn([stockEntries.item_id], {
          item_id: stockEntries.item_id,
          selling_price: stockEntries.selling_price,
          purchase_price: stockEntries.purchase_price,
          supplier_id: stockEntries.supplier_id,
          supplier_name: parties.name,
          supplier_is_active: parties.is_active,
        })
        .from(stockEntries)
        .leftJoin(
          parties,
          and(eq(parties.id, stockEntries.supplier_id), eq(parties.business_id, businessId))
        )
        .where(and(eq(stockEntries.business_id, businessId), inArray(stockEntries.item_id, allIds)))
        .orderBy(stockEntries.item_id, desc(stockEntries.created_at)),
      db
        .select({
          item_id: stockEntries.item_id,
          count: sql<number>`COUNT(*)::int`.as("count"),
        })
        .from(stockEntries)
        .where(and(eq(stockEntries.business_id, businessId), inArray(stockEntries.item_id, allIds)))
        .groupBy(stockEntries.item_id),
    ]);

    const byItem = new Map<
      number,
      { purchased: number; adjusted: number; sold: number; returned: number }
    >();
    for (const row of ledgerRows) {
      const v = byItem.get(row.item_id) ?? {
        purchased: 0,
        adjusted: 0,
        sold: 0,
        returned: 0,
      };
      if (!byItem.has(row.item_id)) byItem.set(row.item_id, v);
      const sum = Number(row.sum_qty ?? 0);
      if (row.movement_type === "PURCHASE") v.purchased += sum;
      else if (row.movement_type === "ADJUSTMENT") v.adjusted += sum;
      else if (row.movement_type === "SALE") v.sold += sum;
      else if (row.movement_type === "RETURN") v.returned += sum;
    }
    const priceByItem = new Map<number, string | null>();
    const purchasePriceByItem = new Map<number, string | null>();
    const supplierIdByItem = new Map<number, number | null>();
    const supplierNameByItem = new Map<number, string | null>();
    const supplierIsActiveByItem = new Map<number, boolean | null>();
    for (const row of latestPricesRows) {
      priceByItem.set(row.item_id, row.selling_price);
      purchasePriceByItem.set(row.item_id, row.purchase_price ?? null);
      supplierIdByItem.set(row.item_id, row.supplier_id ?? null);
      supplierNameByItem.set(row.item_id, row.supplier_name ?? null);
      supplierIsActiveByItem.set(row.item_id, row.supplier_is_active ?? null);
    }
    const thresholdByItem = new Map<number, string | null>();
    for (const r of allMatchingItems) {
      thresholdByItem.set(r.id, r.min_stock_threshold);
    }
    const stockEntriesCountByItem = new Map<number, number>();
    for (const row of entryCountRows) {
      stockEntriesCountByItem.set(row.item_id, row.count ?? 0);
    }

    let lowStockCount = 0;
    let totalStockValueNum = 0;
    let totalPurchasedValueNum = 0;
    let totalQuantityNum = 0;
    let totalLowStockQuantityNum = 0;
    for (const id of allIds) {
      const q = byItem.get(id) ?? { purchased: 0, adjusted: 0, sold: 0, returned: 0 };
      const actual = q.purchased + q.adjusted + q.sold + q.returned;
      totalQuantityNum += actual;
      const price = priceByItem.get(id) ?? null;
      const purchasePrice = purchasePriceByItem.get(id) ?? null;
      if (price != null && actual > 0) totalStockValueNum += actual * parseFloat(price);
      if (purchasePrice != null && actual > 0)
        totalPurchasedValueNum += actual * parseFloat(purchasePrice);
      const threshold = thresholdByItem.get(id) ?? null;
      if (threshold != null && actual < parseFloat(threshold)) {
        lowStockCount++;
        totalLowStockQuantityNum += actual;
      }
    }

    const itemsWithQty: Array<{
      id: number;
      businessId: number;
      itemCode: string;
      name: string;
      hsnCode: string | null;
      sacCode: string | null;
      isTaxable: boolean;
      taxType: string | null;
      cgstRate: string | null;
      sgstRate: string | null;
      igstRate: string | null;
      otherTaxName: string | null;
      otherTaxRate: string | null;
      type: string;
      unit: string;
      description: string | null;
      categoryId: number | null;
      categoryName: string | null;
      minStockThreshold: string | null;
      isActive: boolean;
      createdAt: Date;
      updatedAt: Date;
      quantityPurchased: string | null;
      quantityAdjusted: string | null;
      quantitySold: string | null;
      actualQuantity: string | null;
      stockValue: string | null;
      purchasedValue: string | null;
      isLowStock: boolean | null;
      stockEntriesCount: number;
      defaultRate: string | null;
      supplierId: number | null;
      supplierName: string | null;
      supplierIsActive: boolean | null;
    }> = [];
    for (const r of pageRows) {
      const itemType = r.type ?? "STOCK";
      const isService = itemType === "SERVICE";
      const q = byItem.get(r.id) ?? { purchased: 0, adjusted: 0, sold: 0, returned: 0 };
      const actual = q.purchased + q.adjusted + q.sold + q.returned;
      const price = priceByItem.get(r.id) ?? null;
      const purchasePrice = purchasePriceByItem.get(r.id) ?? null;
      const stockValue =
        !isService && price != null && actual > 0 ? (actual * parseFloat(price)).toFixed(2) : null;
      const purchasedValue =
        !isService && purchasePrice != null && actual > 0
          ? (actual * parseFloat(purchasePrice)).toFixed(2)
          : null;
      const threshold = r.min_stock_threshold != null ? parseFloat(r.min_stock_threshold) : null;
      const isLow = isService ? null : threshold != null && actual < threshold;
      itemsWithQty.push({
        id: r.id,
        businessId: r.business_id,
        itemCode: r.item_code,
        name: r.name,
        hsnCode: r.hsn_code,
        sacCode: r.sac_code,
        isTaxable: r.is_taxable,
        taxType: r.tax_type,
        cgstRate: r.cgst_rate,
        sgstRate: r.sgst_rate,
        igstRate: r.igst_rate,
        otherTaxName: r.other_tax_name,
        otherTaxRate: r.other_tax_rate,
        type: itemType,
        unit: r.unit,
        description: r.description,
        categoryId: r.category_id,
        categoryName: r.categoryName,
        minStockThreshold: r.min_stock_threshold,
        isActive: r.is_active,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        quantityPurchased: isService ? null : q.purchased.toFixed(2),
        quantityAdjusted: isService ? null : q.adjusted.toFixed(2),
        quantitySold: isService ? null : Math.max(0, Math.abs(q.sold) - q.returned).toFixed(2),
        actualQuantity: isService ? null : actual.toFixed(2),
        stockValue,
        purchasedValue,
        isLowStock: isLow,
        stockEntriesCount: stockEntriesCountByItem.get(r.id) ?? 0,
        defaultRate: isService ? (price ?? null) : null,
        supplierId: supplierIdByItem.get(r.id) ?? null,
        supplierName: supplierNameByItem.get(r.id) ?? null,
        supplierIsActive: supplierIsActiveByItem.get(r.id) ?? null,
      });
    }

    return {
      items: itemsWithQty,
      total,
      summary: {
        stockValue: {
          totalItems: total,
          totalQuantity: totalQuantityNum.toFixed(2),
          totalAmount: totalStockValueNum.toFixed(2),
          totalPurchasedValue: totalPurchasedValueNum.toFixed(2),
        },
        lowStock: {
          totalItems: lowStockCount,
          totalQuantity: totalLowStockQuantityNum.toFixed(2),
        },
      },
    };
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
      createdBy?: number | null;
      createdIp?: string | null;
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

    // SERVICE items: no stock ledger (no inventory); STOCK items: record PURCHASE for summary/availability.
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
    const [adjustmentTotals, saleTotals] =
      entryIds.length > 0
        ? await Promise.all([
            this.getAdjustmentTotalsByEntryIds(entryIds),
            this.getSaleTotalsByEntryIds(entryIds),
          ])
        : [new Map<number, string>(), new Map<number, string>()];

    return {
      entries: rows.map((r) => {
        const itemType = r.itemType ?? "STOCK";
        const isService = itemType === "SERVICE";
        const qtyPurchased = String(r.quantity);
        const qtyAdjusted = adjustmentTotals.get(r.id) ?? "0";
        const saleQty = saleTotals.get(r.id) ?? "0";
        const qtySold = Math.abs(parseFloat(saleQty)).toFixed(2);
        const actualQty = (
          parseFloat(qtyPurchased) +
          parseFloat(qtyAdjusted) -
          Math.abs(parseFloat(saleQty))
        ).toFixed(2);
        return {
          id: r.id,
          businessId: r.businessId,
          itemId: r.itemId,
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

  /**
   * Net sold quantity per stock entry (ledger: SALE + reference_type STOCK_ENTRY + reference_id = entry id).
   * SALE quantities are stored as negative values.
   */
  async getSaleTotalsByEntryIds(entryIds: number[]): Promise<Map<number, string>> {
    if (entryIds.length === 0) return new Map();
    const rows = await db
      .select({
        referenceId: stockLedger.reference_id,
        total: sql<string>`coalesce(sum(${stockLedger.quantity})::decimal(15,2), 0)::text`,
      })
      .from(stockLedger)
      .where(
        and(
          eq(stockLedger.movement_type, "SALE"),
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

export class CategoryRepository extends BaseRepository<typeof categories> {
  constructor() {
    super(db, categories, categories.id);
  }

  async createCategory(data: { businessId: number; name: string }, tx?: DrizzleTx) {
    return this.create({ business_id: data.businessId, name: data.name.trim() }, tx);
  }

  /** List categories with optional search by name (case-insensitive). */
  async listByBusiness(businessId: number, opts?: { limit?: number; search?: string }) {
    const limit = opts?.limit ?? 500;
    const searchTerm =
      opts?.search != null && opts.search.trim() !== "" ? opts.search.trim() : null;
    const where =
      searchTerm == null
        ? eq(categories.business_id, businessId)
        : and(
            eq(categories.business_id, businessId),
            ilike(categories.name, likePattern(searchTerm))
          );
    return this.findMany({
      where,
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

export class UnitRepository extends BaseRepository<typeof units> {
  constructor() {
    super(db, units, units.id);
  }

  /** List units: predefined (business_id null) + custom for this business. Optional type filter. */
  async listForBusiness(businessId: number, opts?: { type?: "STOCK" | "SERVICE" }) {
    const conditions = [or(eq(units.business_id, businessId), sql`${units.business_id} IS NULL`)];
    if (opts?.type) conditions.push(eq(units.type, opts.type));
    const where = conditions.length === 1 ? conditions[0] : and(...conditions);
    return db
      .select({ id: units.id, value: units.value, label: units.label, type: units.type })
      .from(units)
      .where(where)
      .orderBy(units.type, units.label);
  }

  /** Get unit by id; returns null if not found. */
  async getById(id: number) {
    return this.findOne([eq(units.id, id)]);
  }

  /** True if a unit with this value already exists (global or for this business). Case-insensitive. */
  async valueExists(businessId: number, value: string): Promise<boolean> {
    const v = value.trim();
    const rows = await db
      .select({ id: units.id })
      .from(units)
      .where(
        or(
          sql`${units.business_id} IS NULL AND LOWER(TRIM(${units.value})) = LOWER(${v})`,
          and(eq(units.business_id, businessId), sql`LOWER(TRIM(${units.value})) = LOWER(${v})`)
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  /** True if another unit (global or this business) has this value, excluding unitId. For update. */
  async valueExistsExcluding(
    businessId: number,
    value: string,
    excludeUnitId: number
  ): Promise<boolean> {
    const v = value.trim();
    const rows = await db
      .select({ id: units.id })
      .from(units)
      .where(
        and(
          sql`${units.id} != ${excludeUnitId}`,
          or(
            sql`${units.business_id} IS NULL AND LOWER(TRIM(${units.value})) = LOWER(${v})`,
            and(eq(units.business_id, businessId), sql`LOWER(TRIM(${units.value})) = LOWER(${v})`)
          )
        )
      )
      .limit(1);
    return rows.length > 0;
  }

  /** Create a custom unit for a business (business_id set). */
  async createCustom(
    data: { businessId: number; value: string; label: string; type: string },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .insert(units)
      .values({
        business_id: data.businessId,
        value: data.value.trim(),
        label: data.label.trim(),
        type: data.type,
      })
      .returning();
    return result[0];
  }

  /** Update a custom unit (only when business_id = businessId). */
  async updateCustom(
    unitId: number,
    businessId: number,
    data: { value?: string; label?: string; type?: string },
    tx?: DrizzleTx
  ) {
    const exec = this.executor(tx);
    const result = await exec
      .update(units)
      .set({
        ...(data.value != null && { value: data.value.trim() }),
        ...(data.label != null && { label: data.label.trim() }),
        ...(data.type != null && { type: data.type }),
      })
      .where(and(eq(units.id, unitId), eq(units.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }

  /** Delete a custom unit (only when business_id = businessId). Predefined units cannot be deleted. */
  async deleteCustom(unitId: number, businessId: number, tx?: DrizzleTx) {
    const exec = this.executor(tx);
    const result = await exec
      .delete(units)
      .where(and(eq(units.id, unitId), eq(units.business_id, businessId)))
      .returning();
    return result[0] ?? null;
  }
}

export const itemRepository = new ItemRepository();
export const categoryRepository = new CategoryRepository();
export const stockEntryRepository = new StockEntryRepository();
export const unitRepository = new UnitRepository();

import { eq, and, sql, inArray, desc } from "drizzle-orm";
import { db } from "../../db/client.js";
import { categories, items, parties, stockEntries, stockLedger } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { findPgDriverError } from "../../utils/map-db-error.js";
import { itemSearchCondition } from "./item-search.js";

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

  /** Find item by name in a business (case-insensitive, trimmed). */
  async findByNameAndBusiness(
    name: string,
    businessId: number,
    opts?: { includeInactive?: boolean }
  ) {
    const conditions = [
      eq(items.business_id, businessId),
      sql`LOWER(TRIM(${items.name})) = LOWER(TRIM(${name}))`,
      ...(opts?.includeInactive ? [] : [eq(items.is_active, true)]),
    ];
    return this.findOne(conditions);
  }

  /** Find item by name excluding a specific item id (for update validation). */
  async findByNameAndBusinessExcluding(
    name: string,
    businessId: number,
    excludeItemId: number,
    opts?: { includeInactive?: boolean }
  ) {
    const conditions = [
      eq(items.business_id, businessId),
      sql`${items.id} != ${excludeItemId}`,
      sql`LOWER(TRIM(${items.name})) = LOWER(TRIM(${name}))`,
      ...(opts?.includeInactive ? [] : [eq(items.is_active, true)]),
    ];
    return this.findOne(conditions);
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

  async getCurrentStock(itemId: number, businessId: number): Promise<number> {
    const result = await db
      .select({
        totalQuantity: sql`COALESCE(SUM(CAST(${stockLedger.quantity} AS numeric)), 0)`,
      })
      .from(stockLedger)
      .where(and(eq(stockLedger.item_id, itemId), eq(stockLedger.business_id, businessId)));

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
      else if (row.movement_type === "SALE" || row.movement_type === "PURCHASE_RETURN")
        v.sold += sum;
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

  async getStockLedger(itemId: number, businessId: number, limit: number = 100) {
    return db
      .select()
      .from(stockLedger)
      .where(and(eq(stockLedger.item_id, itemId), eq(stockLedger.business_id, businessId)))
      .orderBy(sql`${stockLedger.created_at} DESC`)
      .limit(limit);
  }
}

export const itemRepository = new ItemRepository();

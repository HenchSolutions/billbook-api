import { eq, and, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { products, stockLedger } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";

export class ProductRepository extends BaseRepository<typeof products> {
  constructor() {
    super(db, products, products.id);
  }

  protected defaultScope() {
    return eq(products.is_deleted, false);
  }

  /**
   * WHY: All price/rate params are strings — money never touches JS number.
   * Zod enforces string-only at the API boundary.
   */
  async createProduct(
    data: {
      businessId: number;
      name: string;
      type: string;
      hsnCode?: string;
      sacCode?: string;
      unit?: string;
      description?: string;
      sellingPrice?: string;
      purchasePrice?: string;
      cgstRate?: string;
      sgstRate?: string;
      igstRate?: string;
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
        unit: data.unit || "nos",
        description: data.description,
        selling_price: data.sellingPrice ?? null,
        purchase_price: data.purchasePrice ?? null,
        cgst_rate: data.cgstRate ?? "0",
        sgst_rate: data.sgstRate ?? "0",
        igst_rate: data.igstRate ?? "0",
        is_deleted: false,
      },
      tx
    );
  }

  async getProductByIdAndBusiness(id: number, businessId: number) {
    return this.findOne([eq(products.id, id), eq(products.business_id, businessId)]);
  }

  async getProductsByBusiness(businessId: number, limit: number = 100, offset: number = 0) {
    return this.findMany({
      where: eq(products.business_id, businessId),
      limit,
      offset,
      orderBy: { column: products.name },
    });
  }

  async deleteProduct(id: number, tx?: DrizzleTx) {
    return this.update(
      id,
      { is_deleted: true, deleted_at: new Date(), updated_at: new Date() },
      tx
    );
  }

  async getCurrentStock(productId: number): Promise<number> {
    const result = await db
      .select({
        totalQuantity: sql`COALESCE(SUM(CAST(${stockLedger.quantity} AS numeric)), 0)`,
      })
      .from(stockLedger)
      .where(eq(stockLedger.product_id, productId));

    return Number(result[0]?.totalQuantity || 0);
  }

  async getStockByBusiness(businessId: number) {
    const productsWithStock = await db
      .select({
        id: products.id,
        name: products.name,
        type: products.type,
        unit: products.unit,
        quantity: sql`COALESCE(SUM(CAST(${stockLedger.quantity} AS numeric)), 0)`,
      })
      .from(products)
      .leftJoin(
        stockLedger,
        and(eq(stockLedger.product_id, products.id), eq(stockLedger.business_id, businessId))
      )
      .where(and(eq(products.business_id, businessId), eq(products.is_deleted, false)))
      .groupBy(products.id, products.name, products.type, products.unit);

    return productsWithStock;
  }

  async recordStockMovement(
    data: {
      businessId: number;
      productId: number;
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
        product_id: data.productId,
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

  async getStockLedger(productId: number, limit: number = 100) {
    const result = await db
      .select()
      .from(stockLedger)
      .where(eq(stockLedger.product_id, productId))
      .orderBy(sql`${stockLedger.created_at} DESC`)
      .limit(limit);

    return result;
  }
}

export const productRepository = new ProductRepository();

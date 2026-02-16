import { eq } from "drizzle-orm";
import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { products } from "../../db/schema/index.js";
import { ProductSchema } from "../../utils/validation.js";
import { auditService } from "../audit/service.js";
import { productRepository } from "./repository.js";

export class InventoryService {
  async createProduct(
    businessId: number,
    userId: number,
    data: z.infer<typeof ProductSchema>,
    actorRole?: string
  ) {
    const product = await productRepository.createProduct({
      businessId,
      name: data.name,
      type: data.type,
      hsnCode: data.hsnCode,
      sacCode: data.sacCode,
      unit: data.unit,
      description: data.description,
      sellingPrice: data.sellingPrice,
      purchasePrice: data.purchasePrice,
      cgstRate: data.cgstRate,
      sgstRate: data.sgstRate,
      igstRate: data.igstRate,
    });

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "PRODUCT",
      product.id,
      {
        name: data.name,
        type: data.type,
      },
      actorRole
    );

    return product;
  }

  async getProduct(productId: number, businessId: number) {
    const product = await productRepository.findOne([
      eq(products.id, productId),
      eq(products.business_id, businessId),
    ]);
    if (!product) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });

    const currentStock = await productRepository.getCurrentStock(productId);

    return { product, currentStock };
  }

  async listProducts(businessId: number) {
    return productRepository.findMany({ where: eq(products.business_id, businessId) });
  }

  async updateProduct(
    productId: number,
    businessId: number,
    updates: Partial<z.infer<typeof ProductSchema>>,
    userId: number,
    actorRole?: string
  ) {
    const product = await productRepository.findOne([
      eq(products.id, productId),
      eq(products.business_id, businessId),
    ]);
    if (!product) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });

    // WHY: sellingPrice etc. are already strings from Zod — no .toString() needed
    const updated = await productRepository.update(productId, {
      name: updates.name ?? product.name,
      type: updates.type ?? product.type,
      hsn_code: updates.hsnCode ?? product.hsn_code,
      sac_code: updates.sacCode ?? product.sac_code,
      unit: updates.unit ?? product.unit,
      description: updates.description ?? product.description,
      selling_price: updates.sellingPrice ?? product.selling_price,
      purchase_price: updates.purchasePrice ?? product.purchase_price,
      cgst_rate: updates.cgstRate ?? product.cgst_rate,
      sgst_rate: updates.sgstRate ?? product.sgst_rate,
      igst_rate: updates.igstRate ?? product.igst_rate,
      updated_at: new Date(),
    });
    if (!updated) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "PRODUCT",
      productId,
      updates,
      actorRole
    );

    return updated;
  }

  async deleteProduct(productId: number, businessId: number, userId: number, actorRole?: string) {
    const product = await productRepository.findOne([
      eq(products.id, productId),
      eq(products.business_id, businessId),
    ]);
    if (!product) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });
    const deleted = await productRepository.deleteProduct(productId);
    if (!deleted) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });
    await auditService.logAction(
      businessId,
      userId,
      "DELETE",
      "PRODUCT",
      productId,
      undefined,
      actorRole
    );
    return deleted;
  }

  async getStockReport(businessId: number) {
    return productRepository.getStockByBusiness(businessId);
  }

  /**
   * Adjust stock for a product. Restricted to OWNER role (enforced at route level).
   * Every adjustment is audit-logged with before/after quantities, reason, and actor
   * for forensic review. Quantity is bounded to ±10,000 per operation (Zod-enforced).
   * WHY: Stock adjustments directly affect financial position — full traceability is
   * mandatory for audit compliance.
   */
  async adjustStock(
    businessId: number,
    productId: number,
    quantity: string,
    userId: number,
    reason?: string,
    actorRole?: string
  ) {
    const product = await productRepository.findOne([
      eq(products.id, productId),
      eq(products.business_id, businessId),
    ]);
    if (!product) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });

    // Capture stock BEFORE adjustment for audit trail
    const beforeQuantity = await productRepository.getCurrentStock(productId);

    const movement = await productRepository.recordStockMovement({
      businessId,
      productId,
      movementType: "ADJUSTMENT",
      quantity,
      referenceType: "ADJUSTMENT",
      notes: reason,
      createdBy: userId,
    });

    // Capture stock AFTER adjustment
    const afterQuantity = await productRepository.getCurrentStock(productId);

    // Audit log captures before/after quantities for forensic review
    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "STOCK_ADJUSTMENT",
      movement.id,
      {
        productId,
        productName: product.name,
        quantity,
        beforeQuantity,
        afterQuantity,
        reason: reason || "No reason provided",
        actorUserId: userId,
      },
      actorRole
    );

    return movement;
  }

  async getStockLedger(productId: number, businessId: number) {
    const product = await productRepository.findOne([
      eq(products.id, productId),
      eq(products.business_id, businessId),
    ]);
    if (!product) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });

    return productRepository.getStockLedger(productId);
  }
}

export const inventoryService = new InventoryService();

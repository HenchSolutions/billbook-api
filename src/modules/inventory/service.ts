import { eq } from "drizzle-orm";
import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants";
import { products } from "../../db/schema";
import { ProductSchema } from "../../utils/validation";
import { auditService } from "../audit/service";
import { productRepository } from "./repository";

export class InventoryService {
  async createProduct(businessId: number, userId: number, data: z.infer<typeof ProductSchema>) {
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

    await auditService.logAction(businessId, userId, "CREATE", "PRODUCT", product.id, {
      name: data.name,
      type: data.type,
    });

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
    userId: number
  ) {
    const product = await productRepository.findOne([
      eq(products.id, productId),
      eq(products.business_id, businessId),
    ]);
    if (!product) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });

    const updated = await productRepository.update(productId, {
      name: updates.name ?? product.name,
      type: updates.type ?? product.type,
      hsn_code: updates.hsnCode ?? product.hsn_code,
      sac_code: updates.sacCode ?? product.sac_code,
      unit: updates.unit ?? product.unit,
      description: updates.description ?? product.description,
      selling_price:
        updates.sellingPrice != null ? updates.sellingPrice.toString() : product.selling_price,
      purchase_price:
        updates.purchasePrice != null ? updates.purchasePrice.toString() : product.purchase_price,
      cgst_rate: updates.cgstRate != null ? updates.cgstRate.toString() : product.cgst_rate,
      sgst_rate: updates.sgstRate != null ? updates.sgstRate.toString() : product.sgst_rate,
      igst_rate: updates.igstRate != null ? updates.igstRate.toString() : product.igst_rate,
      updated_at: new Date(),
    });
    if (!updated) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(businessId, userId, "UPDATE", "PRODUCT", productId, updates);

    return updated;
  }

  async deleteProduct(productId: number, businessId: number, userId: number) {
    const product = await productRepository.findOne([
      eq(products.id, productId),
      eq(products.business_id, businessId),
    ]);
    if (!product) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });
    const deleted = await productRepository.deleteProduct(productId);
    if (!deleted) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });
    await auditService.logAction(businessId, userId, "DELETE", "PRODUCT", productId);
    return deleted;
  }

  async getStockReport(businessId: number) {
    return productRepository.getStockByBusiness(businessId);
  }

  async adjustStock(
    businessId: number,
    productId: number,
    quantity: string,
    userId: number,
    reason?: string
  ) {
    const product = await productRepository.findOne([
      eq(products.id, productId),
      eq(products.business_id, businessId),
    ]);
    if (!product) throw new ApiError(404, "Product not found", { code: ErrorCode.NOT_FOUND });

    const movement = await productRepository.recordStockMovement({
      businessId,
      productId,
      movementType: "ADJUSTMENT",
      quantity,
      referenceType: "ADJUSTMENT",
      notes: reason,
    });

    await auditService.logAction(businessId, userId, "CREATE", "STOCK_ADJUSTMENT", movement.id, {
      productId,
      quantity,
      reason,
    });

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

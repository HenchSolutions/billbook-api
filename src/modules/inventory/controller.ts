import { Request, Response } from "express";
import {
  toProductResponseDto,
  toProductDetailResponseDto,
  toStockMovementResponseDto,
} from "../../dtos/index.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { ProductSchema, StockAdjustmentSchema } from "../../utils/validation.js";
import { inventoryService } from "./service.js";

export class InventoryController {
  async createProduct(req: Request, res: Response) {
    const validated = ProductSchema.parse(req.body);

    const product = await inventoryService.createProduct(
      getBusinessId(req),
      getUserId(req),
      validated,
      getUser(req).role
    );

    return ResponseHelper.created(
      res,
      toProductResponseDto(product),
      "Product created successfully"
    );
  }

  async getProduct(req: Request, res: Response) {
    const { productId } = req.params;
    const result = await inventoryService.getProduct(parseInt(productId), getBusinessId(req));
    return ResponseHelper.success(
      res,
      toProductDetailResponseDto(result.product, result.currentStock),
      "Product retrieved successfully"
    );
  }

  async listProducts(req: Request, res: Response) {
    const products = await inventoryService.listProducts(getBusinessId(req));
    return ResponseHelper.success(
      res,
      { products: products.map(toProductResponseDto), count: products.length },
      "Products retrieved successfully"
    );
  }

  async updateProduct(req: Request, res: Response) {
    const { productId } = req.params;
    const validated = ProductSchema.partial().parse(req.body);
    const updated = await inventoryService.updateProduct(
      parseInt(productId),
      getBusinessId(req),
      validated,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toProductResponseDto(updated),
      "Product updated successfully"
    );
  }

  async deleteProduct(req: Request, res: Response) {
    const { productId } = req.params;
    const deleted = await inventoryService.deleteProduct(
      parseInt(productId),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toProductResponseDto(deleted),
      "Product deleted successfully"
    );
  }

  async getStockReport(req: Request, res: Response) {
    const stock = await inventoryService.getStockReport(getBusinessId(req));
    return ResponseHelper.success(
      res,
      { stock, count: stock.length },
      "Stock report retrieved successfully"
    );
  }

  async adjustStock(req: Request, res: Response) {
    const { productId } = req.params;
    const validated = StockAdjustmentSchema.parse(req.body);
    const user = getUser(req);

    const adjustment = await inventoryService.adjustStock(
      getBusinessId(req),
      parseInt(productId),
      validated.quantity,
      getUserId(req),
      validated.reason,
      user.role
    );

    return ResponseHelper.created(
      res,
      toStockMovementResponseDto(adjustment),
      "Stock adjusted successfully"
    );
  }

  async getStockLedger(req: Request, res: Response) {
    const { productId } = req.params;
    const ledger = await inventoryService.getStockLedger(parseInt(productId), getBusinessId(req));
    return ResponseHelper.success(
      res,
      { ledger: ledger.map(toStockMovementResponseDto), count: ledger.length },
      "Stock ledger retrieved successfully"
    );
  }
}

export const inventoryController = new InventoryController();

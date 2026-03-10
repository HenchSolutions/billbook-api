import { Request, Response } from "express";
import {
  toCategoryResponseDto,
  toItemResponseDto,
  toItemDetailResponseDto,
  toStockMovementResponseDto,
  toStockEntryResponseDto,
  type StockListItemDto,
} from "../../dtos/index.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import {
  CategorySchema,
  ItemSchema,
  StockAdjustmentSchema,
  StockEntrySchema,
  UpdateStockEntrySchema,
  UnitSchema,
  UpdateUnitSchema,
} from "../../utils/validation.js";
import { inventoryService } from "./service.js";

export class InventoryController {
  async createItem(req: Request, res: Response) {
    const validated = ItemSchema.parse(req.body);
    const item = await inventoryService.createItem(
      getBusinessId(req),
      getUserId(req),
      validated,
      getUser(req).role
    );
    return ResponseHelper.created(res, toItemResponseDto(item), "Item created successfully");
  }

  async getItem(req: Request, res: Response) {
    const { itemId } = req.params;
    const result = await inventoryService.getItem(parseInt(itemId), getBusinessId(req));
    return ResponseHelper.success(
      res,
      toItemDetailResponseDto(result.item, result.currentStock, result.categoryName),
      "Item retrieved successfully"
    );
  }

  async listItems(req: Request, res: Response) {
    const businessId = getBusinessId(req);
    const categoryId =
      req.query.categoryId != null ? parseInt(String(req.query.categoryId)) : undefined;
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const limit = req.query.limit != null ? parseInt(String(req.query.limit)) : undefined;
    const offset = req.query.offset != null ? parseInt(String(req.query.offset)) : undefined;
    const includeInactive =
      req.query.includeInactive === "true" || req.query.includeInactive === "1";
    const { items: rows, total } = await inventoryService.listItems(businessId, {
      categoryId,
      search,
      limit,
      offset,
      includeInactive,
    });
    const items = rows.map((row) =>
      toItemResponseDto(
        row,
        "categoryName" in row ? (row as { categoryName: string | null }).categoryName : null
      )
    );
    return ResponseHelper.success(
      res,
      { items, count: items.length, total },
      "Items retrieved successfully"
    );
  }

  async updateItem(req: Request, res: Response) {
    const { itemId } = req.params;
    const validated = ItemSchema.partial().parse(req.body);
    const updated = await inventoryService.updateItem(
      parseInt(itemId),
      getBusinessId(req),
      validated,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(res, toItemResponseDto(updated), "Item updated successfully");
  }

  async deleteItem(req: Request, res: Response) {
    const { itemId } = req.params;
    const deleted = await inventoryService.deleteItem(
      parseInt(itemId),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(res, toItemResponseDto(deleted), "Item deleted successfully");
  }

  async getStockList(req: Request, res: Response) {
    const businessId = getBusinessId(req);
    const categoryId =
      req.query.categoryId != null ? parseInt(String(req.query.categoryId)) : undefined;
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const limit = req.query.limit != null ? parseInt(String(req.query.limit)) : undefined;
    const offset = req.query.offset != null ? parseInt(String(req.query.offset)) : undefined;
    const result = await inventoryService.getStockList(businessId, {
      categoryId,
      search,
      limit,
      offset,
    });
    const stock: StockListItemDto[] = result.items.map((r) => ({
      item: {
        id: r.id,
        businessId: r.businessId,
        name: r.name,
        type: r.type,
        hsnCode: r.hsnCode,
        sacCode: r.sacCode,
        categoryId: r.categoryId,
        categoryName: r.categoryName,
        unit: r.unit,
        description: r.description,
        isTaxable: r.isTaxable,
        taxType: r.taxType,
        cgstRate: r.cgstRate,
        sgstRate: r.sgstRate,
        igstRate: r.igstRate,
        otherTaxName: r.otherTaxName,
        otherTaxRate: r.otherTaxRate,
        minStockThreshold: r.minStockThreshold,
        isActive: r.isActive,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      },
      itemId: r.id,
      itemName: r.name,
      hsnCode: r.hsnCode,
      sacCode: r.sacCode,
      isTaxable: r.isTaxable,
      taxType: r.taxType,
      cgstRate: r.cgstRate,
      sgstRate: r.sgstRate,
      igstRate: r.igstRate,
      otherTaxName: r.otherTaxName,
      otherTaxRate: r.otherTaxRate,
      itemType: r.type === "SERVICE" ? "SERVICE" : "STOCK",
      unit: r.unit,
      categoryId: r.categoryId,
      categoryName: r.categoryName,
      minStockThreshold: r.minStockThreshold,
      quantityPurchased: r.quantityPurchased,
      quantityAdjusted: r.quantityAdjusted,
      quantitySold: r.quantitySold,
      actualQuantity: r.actualQuantity,
      stockValue: r.stockValue,
      purchasedValue: r.purchasedValue,
      isLowStock: r.isLowStock,
      stockEntriesCount: r.stockEntriesCount,
      defaultRate: r.defaultRate,
      supplierId: r.supplierId,
      supplierName: r.supplierName,
      supplierIsActive: r.supplierIsActive,
    }));
    return ResponseHelper.success(
      res,
      {
        stock,
        count: stock.length,
        total: result.total,
        summary: result.summary,
      },
      "Stock list retrieved successfully"
    );
  }

  async adjustStock(req: Request, res: Response) {
    const { itemId } = req.params;
    const validated = StockAdjustmentSchema.parse(req.body);
    const adjustment = await inventoryService.adjustStock(
      getBusinessId(req),
      parseInt(itemId),
      validated.quantity,
      getUserId(req),
      validated.reason,
      getUser(req).role,
      validated.stockEntryId
    );
    return ResponseHelper.created(
      res,
      toStockMovementResponseDto(adjustment),
      "Stock adjusted successfully"
    );
  }

  async getStockLedger(req: Request, res: Response) {
    const { itemId } = req.params;
    const ledger = await inventoryService.getStockLedger(parseInt(itemId), getBusinessId(req));
    return ResponseHelper.success(
      res,
      { ledger: ledger.map(toStockMovementResponseDto), count: ledger.length },
      "Stock ledger retrieved successfully"
    );
  }

  async createStockEntry(req: Request, res: Response) {
    const validated = StockEntrySchema.parse(req.body);
    const entry = await inventoryService.createStockEntry(
      getBusinessId(req),
      getUserId(req),
      validated,
      getUser(req).role
    );
    return ResponseHelper.created(
      res,
      toStockEntryResponseDto(entry),
      "Stock entry created successfully"
    );
  }

  async getStockEntry(req: Request, res: Response) {
    const { entryId } = req.params;
    const result = await inventoryService.getStockEntry(parseInt(entryId), getBusinessId(req));
    return ResponseHelper.success(
      res,
      toStockEntryResponseDto(result.entry, result.computed),
      "Stock entry retrieved successfully"
    );
  }

  async updateStockEntry(req: Request, res: Response) {
    const { entryId } = req.params;
    const validated = UpdateStockEntrySchema.parse(req.body);
    const updated = await inventoryService.updateStockEntry(
      parseInt(entryId),
      getBusinessId(req),
      validated,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toStockEntryResponseDto(updated),
      "Stock entry updated successfully"
    );
  }

  async listStockEntriesByItem(req: Request, res: Response) {
    const { itemId } = req.params;
    const list = await inventoryService.listStockEntriesByItem(
      parseInt(itemId),
      getBusinessId(req)
    );
    const entries = list.map(({ entry, computed }) => toStockEntryResponseDto(entry, computed));
    return ResponseHelper.success(
      res,
      { entries, count: entries.length },
      "Stock entries retrieved successfully"
    );
  }

  async listStockEntries(req: Request, res: Response) {
    const businessId = getBusinessId(req);
    const itemId = req.query.itemId != null ? parseInt(String(req.query.itemId)) : undefined;
    const categoryId =
      req.query.categoryId != null ? parseInt(String(req.query.categoryId)) : undefined;
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const limit = req.query.limit != null ? parseInt(String(req.query.limit)) : undefined;
    const offset = req.query.offset != null ? parseInt(String(req.query.offset)) : undefined;

    const result = await inventoryService.listStockEntriesWithItemDetails(businessId, {
      itemId,
      categoryId,
      search,
      limit,
      offset,
    });

    const entries = result.entries.map((e) => ({
      id: e.id,
      businessId: e.businessId,
      item: {
        id: e.itemId,
        businessId: e.itemBusinessId,
        name: e.itemName,
        type: e.itemType,
        hsnCode: e.hsnCode,
        sacCode: e.sacCode,
        categoryId: e.categoryId,
        categoryName: e.categoryName,
        unit: e.unit,
        description: e.itemDescription,
        isTaxable: e.isTaxable,
        taxType: e.taxType,
        cgstRate: e.cgstRate,
        sgstRate: e.sgstRate,
        igstRate: e.igstRate,
        otherTaxName: e.otherTaxName,
        otherTaxRate: e.otherTaxRate,
        minStockThreshold: e.itemMinStockThreshold,
        isActive: e.itemIsActive,
        createdAt: e.itemCreatedAt,
        updatedAt: e.itemUpdatedAt,
      },
      itemId: e.itemId,
      itemName: e.itemName,
      hsnCode: e.hsnCode,
      sacCode: e.sacCode,
      isTaxable: e.isTaxable,
      taxType: e.taxType,
      cgstRate: e.cgstRate,
      sgstRate: e.sgstRate,
      igstRate: e.igstRate,
      otherTaxName: e.otherTaxName,
      otherTaxRate: e.otherTaxRate,
      itemType: e.itemType === "SERVICE" ? "SERVICE" : "STOCK",
      unit: e.unit,
      categoryId: e.categoryId,
      categoryName: e.categoryName,
      purchaseDate: e.purchaseDate,
      quantity: e.quantity,
      sellingPrice: e.sellingPrice,
      purchasePrice: e.purchasePrice,
      supplierId: e.supplierId,
      supplierName: e.supplierName,
      supplierIsActive: e.supplierIsActive,
      quantityPurchased: e.quantityPurchased,
      quantityAdjusted: e.quantityAdjusted,
      quantitySold: e.quantitySold,
      actualQuantity: e.actualQuantity,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    }));

    return ResponseHelper.success(
      res,
      { entries, count: entries.length, total: result.total },
      "Stock entries retrieved successfully"
    );
  }

  async createCategory(req: Request, res: Response) {
    const validated = CategorySchema.parse(req.body);
    const category = await inventoryService.createCategory(
      getBusinessId(req),
      getUserId(req),
      validated,
      getUser(req).role
    );
    return ResponseHelper.created(
      res,
      toCategoryResponseDto(category),
      "Category created successfully"
    );
  }

  async listCategories(req: Request, res: Response) {
    const categories = await inventoryService.listCategories(getBusinessId(req));
    return ResponseHelper.success(
      res,
      { categories: categories.map(toCategoryResponseDto), count: categories.length },
      "Categories retrieved successfully"
    );
  }

  async listUnits(req: Request, res: Response) {
    const businessId = getBusinessId(req);
    const type =
      req.query.type === "STOCK" || req.query.type === "SERVICE" ? req.query.type : undefined;
    const units = await inventoryService.listUnits(businessId, type);
    return ResponseHelper.success(
      res,
      { units, count: units.length },
      "Units retrieved successfully"
    );
  }

  async createUnit(req: Request, res: Response) {
    const validated = UnitSchema.parse(req.body);
    const unit = await inventoryService.createUnit(
      getBusinessId(req),
      validated,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.created(
      res,
      { id: unit.id, value: unit.value, label: unit.label, type: unit.type },
      "Unit created successfully"
    );
  }

  async updateUnit(req: Request, res: Response) {
    const { unitId } = req.params;
    const validated = UpdateUnitSchema.parse(req.body);
    const unit = await inventoryService.updateUnit(
      parseInt(unitId),
      getBusinessId(req),
      validated,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      { id: unit.id, value: unit.value, label: unit.label, type: unit.type },
      "Unit updated successfully"
    );
  }

  async deleteUnit(req: Request, res: Response) {
    const { unitId } = req.params;
    await inventoryService.deleteUnit(
      parseInt(unitId),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(res, null, "Unit deleted successfully");
  }

  async getCategory(req: Request, res: Response) {
    const { categoryId } = req.params;
    const category = await inventoryService.getCategory(parseInt(categoryId), getBusinessId(req));
    return ResponseHelper.success(
      res,
      toCategoryResponseDto(category),
      "Category retrieved successfully"
    );
  }

  async updateCategory(req: Request, res: Response) {
    const { categoryId } = req.params;
    const validated = CategorySchema.parse(req.body);
    const updated = await inventoryService.updateCategory(
      parseInt(categoryId),
      getBusinessId(req),
      getUserId(req),
      validated,
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toCategoryResponseDto(updated),
      "Category updated successfully"
    );
  }

  async deleteCategory(req: Request, res: Response) {
    const { categoryId } = req.params;
    const deleted = await inventoryService.deleteCategory(
      parseInt(categoryId),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toCategoryResponseDto(deleted),
      "Category deleted successfully"
    );
  }
}

export const inventoryController = new InventoryController();

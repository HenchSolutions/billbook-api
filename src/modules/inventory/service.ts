import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { formatIsoDateInTimeZone } from "../../utils/business-timezone.js";
import { moneyAdd, moneyIsNegative } from "../../utils/money.js";
import {
  CategorySchema,
  ItemSchema,
  StockEntrySchema,
  UpdateStockEntrySchema,
  UnitSchema,
  UpdateUnitSchema,
} from "../../utils/validation/index.js";
import { checkLowStockAlert } from "../alerts/service.js";
import { auditService } from "../audit/service.js";
import { partyRepository } from "../parties/repository.js";
import {
  categoryRepository,
  itemRepository,
  stockEntryRepository,
  unitRepository,
} from "./repository.js";

export class InventoryService {
  async createItem(
    businessId: number,
    userId: number,
    data: z.infer<typeof ItemSchema>,
    actorRole?: string,
    opts?: { createdIp?: string }
  ) {
    const name = data.name.trim();
    if (!name) {
      throw new ApiError(400, "Item name is required", { code: ErrorCode.BAD_REQUEST });
    }
    const existing = await itemRepository.findByNameAndBusiness(name, businessId, {
      includeInactive: true,
    });
    if (existing) {
      throw new ApiError(409, "Item with this name already exists", {
        code: ErrorCode.CONFLICT,
      });
    }

    await this.assertOwnCategory(data.categoryId, businessId);
    const item = await itemRepository.createItem({
      businessId,
      name,
      type: data.type,
      hsnCode: data.hsnCode ?? undefined,
      sacCode: data.sacCode ?? undefined,
      categoryId: data.categoryId ?? null,
      unit: data.unit,
      description: data.description ?? undefined,
      isTaxable: data.isTaxable,
      taxType: data.taxType,
      cgstRate: data.cgstRate,
      sgstRate: data.sgstRate,
      igstRate: data.igstRate,
      otherTaxName: data.otherTaxName ?? undefined,
      otherTaxRate: data.otherTaxRate,
      minStockThreshold: data.minStockThreshold ?? null,
      createdBy: userId,
      createdIp: opts?.createdIp ?? undefined,
    });

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "ITEM",
      item.id,
      { name: data.name, type: data.type },
      actorRole
    );

    if (item.type === "STOCK" && item.min_stock_threshold != null) {
      await checkLowStockAlert(businessId, item.id);
    }

    return item;
  }

  async getItem(itemId: number, businessId: number) {
    const item = await itemRepository.getItemByIdAndBusiness(itemId, businessId, {
      includeInactive: true,
    });
    if (!item) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });

    let categoryName: string | null = null;
    if (item.category_id != null) {
      const cat = await categoryRepository.getByIdAndBusiness(item.category_id, businessId);
      categoryName = cat?.name ?? null;
    }
    const currentStock = await itemRepository.getCurrentStock(itemId, businessId);
    return { item, categoryName, currentStock };
  }

  async listItems(
    businessId: number,
    opts?: {
      categoryId?: number;
      search?: string;
      limit?: number;
      offset?: number;
      includeInactive?: boolean;
    }
  ) {
    return itemRepository.getItemsByBusiness(businessId, {
      ...opts,
      activeOnly: opts?.includeInactive !== true,
    });
  }

  async updateItem(
    itemId: number,
    businessId: number,
    updates: Partial<z.infer<typeof ItemSchema>>,
    userId: number,
    actorRole?: string,
    opts?: { updatedIp?: string }
  ) {
    const item = await itemRepository.getItemByIdAndBusiness(itemId, businessId, {
      includeInactive: true,
    });
    if (!item) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });

    let normalizedName: string | undefined;
    if (updates.name !== undefined) {
      normalizedName = updates.name.trim();
      if (!normalizedName) {
        throw new ApiError(400, "Item name is required", { code: ErrorCode.BAD_REQUEST });
      }
      const existing = await itemRepository.findByNameAndBusinessExcluding(
        normalizedName,
        businessId,
        itemId,
        { includeInactive: true }
      );
      if (existing) {
        throw new ApiError(409, "Item with this name already exists", {
          code: ErrorCode.CONFLICT,
        });
      }
    }

    await this.assertOwnCategory(updates.categoryId, businessId);
    const isActiveDefined = updates.isActive !== undefined;
    const isActive = isActiveDefined ? updates.isActive : item.is_active;

    const updated = await itemRepository.update(itemId, {
      name: normalizedName ?? item.name,
      type: updates.type ?? item.type,
      hsn_code: updates.hsnCode ?? item.hsn_code,
      sac_code: updates.sacCode ?? item.sac_code,
      category_id: updates.categoryId !== undefined ? updates.categoryId : item.category_id,
      unit: updates.unit ?? item.unit,
      description: updates.description ?? item.description,
      is_taxable: updates.isTaxable ?? item.is_taxable,
      tax_type: updates.taxType ?? item.tax_type,
      cgst_rate: updates.cgstRate ?? item.cgst_rate,
      sgst_rate: updates.sgstRate ?? item.sgst_rate,
      igst_rate: updates.igstRate ?? item.igst_rate,
      other_tax_name: updates.otherTaxName ?? item.other_tax_name,
      other_tax_rate: updates.otherTaxRate ?? item.other_tax_rate,
      min_stock_threshold:
        updates.minStockThreshold !== undefined
          ? updates.minStockThreshold
          : item.min_stock_threshold,
      ...(isActiveDefined ? { is_active: isActive } : {}),
      updated_by: userId,
      updated_ip: opts?.updatedIp ?? undefined,
      updated_at: new Date(),
    });
    if (!updated) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(businessId, userId, "UPDATE", "ITEM", itemId, updates, actorRole);

    if (updated.type === "STOCK") {
      await checkLowStockAlert(businessId, itemId);
    }

    return updated;
  }

  async deleteItem(itemId: number, businessId: number, userId: number, actorRole?: string) {
    const item = await itemRepository.getItemByIdAndBusiness(itemId, businessId, {
      includeInactive: true,
    });
    if (!item) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });
    const updated = await itemRepository.setItemActiveState(itemId, false);
    if (!updated) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });
    await auditService.logAction(
      businessId,
      userId,
      "DEACTIVATE",
      "ITEM",
      itemId,
      undefined,
      actorRole
    );
    return updated;
  }

  async getStockList(
    businessId: number,
    opts: { categoryId?: number; search?: string; limit?: number; offset?: number }
  ) {
    return itemRepository.getStockListWithSummary(businessId, opts);
  }

  async listUnits(businessId: number, type?: "STOCK" | "SERVICE") {
    return unitRepository.listForBusiness(businessId, type ? { type } : undefined);
  }

  async createUnit(
    businessId: number,
    data: z.infer<typeof UnitSchema>,
    userId: number,
    actorRole?: string
  ) {
    const exists = await unitRepository.valueExists(businessId, data.value);
    if (exists) {
      throw new ApiError(409, "A unit with this value already exists", {
        code: ErrorCode.CONFLICT,
      });
    }
    const unit = await unitRepository.createCustom({
      businessId,
      value: data.value,
      label: data.label,
      type: data.type,
    });
    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "UNIT",
      unit.id,
      { value: unit.value, label: unit.label, type: unit.type },
      actorRole
    );
    return unit;
  }

  async updateUnit(
    unitId: number,
    businessId: number,
    data: z.infer<typeof UpdateUnitSchema>,
    userId: number,
    actorRole?: string
  ) {
    const existing = await unitRepository.getById(unitId);
    if (!existing) throw new ApiError(404, "Unit not found", { code: ErrorCode.NOT_FOUND });
    if (existing.business_id !== businessId) {
      throw new ApiError(403, "Cannot update a predefined unit", { code: ErrorCode.FORBIDDEN });
    }
    if (data.value != null) {
      const newVal = data.value.trim().toLowerCase();
      if (newVal !== existing.value.toLowerCase()) {
        const exists = await unitRepository.valueExistsExcluding(businessId, data.value, unitId);
        if (exists) {
          throw new ApiError(409, "A unit with this value already exists", {
            code: ErrorCode.CONFLICT,
          });
        }
      }
    }
    const updated = await unitRepository.updateCustom(unitId, businessId, data);
    if (!updated) throw new ApiError(404, "Unit not found", { code: ErrorCode.NOT_FOUND });
    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "UNIT",
      unitId,
      { value: updated.value, label: updated.label, type: updated.type },
      actorRole
    );
    return updated;
  }

  async deleteUnit(unitId: number, businessId: number, userId: number, actorRole?: string) {
    const existing = await unitRepository.getById(unitId);
    if (!existing) throw new ApiError(404, "Unit not found", { code: ErrorCode.NOT_FOUND });
    if (existing.business_id !== businessId) {
      throw new ApiError(403, "Cannot delete a predefined unit", { code: ErrorCode.FORBIDDEN });
    }
    const deleted = await unitRepository.deleteCustom(unitId, businessId);
    if (!deleted) throw new ApiError(404, "Unit not found", { code: ErrorCode.NOT_FOUND });
    await auditService.logAction(
      businessId,
      userId,
      "DELETE",
      "UNIT",
      unitId,
      { value: deleted.value, label: deleted.label },
      actorRole
    );
    return deleted;
  }

  private async assertOwnCategory(categoryId: number | null | undefined, businessId: number) {
    if (categoryId == null) return;
    if (!(await categoryRepository.getByIdAndBusiness(categoryId, businessId))) {
      throw new ApiError(404, "Category not found", { code: ErrorCode.NOT_FOUND });
    }
  }

  private async assertOwnSupplier(supplierId: number | null | undefined, businessId: number) {
    if (supplierId == null) return;
    const supplier = await partyRepository.getPartyByIdAndBusiness(supplierId, businessId, {
      includeInactive: true,
    });
    if (!supplier) throw new ApiError(404, "Supplier not found", { code: ErrorCode.NOT_FOUND });
  }

  async adjustStock(
    businessId: number,
    itemId: number,
    quantity: string,
    userId: number,
    reason: string,
    stockEntryId: number,
    actorRole?: string
  ) {
    const item = await itemRepository.getItemByIdAndBusiness(itemId, businessId);
    if (!item) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });
    if (item.type !== "STOCK") {
      throw new ApiError(400, "Stock adjustments are only for STOCK type items", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const entry = await stockEntryRepository.getByIdAndBusiness(stockEntryId, businessId);
    if (!entry) throw new ApiError(404, "Stock entry not found", { code: ErrorCode.NOT_FOUND });
    if (entry.item_id !== itemId) {
      throw new ApiError(400, "Stock entry does not belong to this item", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const beforeQuantity = await itemRepository.getCurrentStock(itemId, businessId);
    const movement = await stockEntryRepository.transaction(async (tx) => {
      const left = await stockEntryRepository.lockAndGetQuantity(stockEntryId, businessId, tx);
      if (moneyIsNegative(moneyAdd(left, quantity))) {
        throw new ApiError(
          400,
          `Only ${left} left in this batch, so it can't go down by that much.`,
          {
            code: ErrorCode.BAD_REQUEST,
          }
        );
      }
      return itemRepository.recordStockMovement(
        {
          businessId,
          itemId,
          movementType: "ADJUSTMENT",
          quantity,
          referenceType: "STOCK_ENTRY",
          referenceId: stockEntryId,
          notes: reason,
          createdBy: userId,
        },
        tx
      );
    });
    const afterQuantity = await itemRepository.getCurrentStock(itemId, businessId);

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "STOCK_ADJUSTMENT",
      movement.id,
      {
        itemId,
        itemName: item.name,
        quantity,
        beforeQuantity,
        afterQuantity,
        reason: reason || "No reason provided",
        actorUserId: userId,
        stockEntryId,
      },
      actorRole
    );

    await checkLowStockAlert(businessId, itemId);

    return movement;
  }

  async getStockLedger(itemId: number, businessId: number) {
    const item = await itemRepository.getItemByIdAndBusiness(itemId, businessId);
    if (!item) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });
    return itemRepository.getStockLedger(itemId, businessId);
  }

  async createStockEntry(
    businessId: number,
    userId: number,
    data: z.infer<typeof StockEntrySchema>,
    actorRole?: string,
    opts?: { createdIp?: string }
  ) {
    const item = await itemRepository.getItemByIdAndBusiness(data.itemId, businessId);
    if (!item) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });

    await this.assertOwnSupplier(data.supplierId, businessId);

    if (item.type === "SERVICE" && data.quantity != null && data.quantity !== "1") {
      throw new ApiError(400, "quantity must be 1 for SERVICE items", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    let quantity: string;
    if (item.type === "SERVICE") {
      quantity = "1";
    } else {
      if (data.quantity == null) {
        throw new ApiError(400, "quantity is required for STOCK items", {
          code: ErrorCode.BAD_REQUEST,
        });
      }
      quantity = data.quantity;
    }

    const purchaseDate = data.purchaseDate ?? formatIsoDateInTimeZone(new Date(), "Asia/Kolkata");
    const entry = await stockEntryRepository.transaction(async (tx) =>
      stockEntryRepository.createStockEntry(
        {
          businessId,
          itemId: data.itemId,
          purchaseDate,
          quantity,
          sellingPrice: data.sellingPrice,
          purchasePrice: data.purchasePrice,
          supplierId: data.supplierId ?? null,
          createdBy: userId,
          createdIp: opts?.createdIp ?? undefined,
        },
        tx,
        { skipLedger: item.type === "SERVICE" }
      )
    );

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "STOCK_ENTRY",
      entry.id,
      { itemId: data.itemId, quantity, purchaseDate },
      actorRole
    );

    if (item.type === "STOCK") {
      await checkLowStockAlert(businessId, data.itemId);
    }

    return entry;
  }

  async getStockEntry(entryId: number, businessId: number) {
    const entry = await stockEntryRepository.getByIdAndBusiness(entryId, businessId);
    if (!entry) throw new ApiError(404, "Stock entry not found", { code: ErrorCode.NOT_FOUND });
    const [adjustmentTotals, ledgerNet] = await Promise.all([
      stockEntryRepository.getAdjustmentTotalsByEntryIds([entry.id], businessId),
      stockEntryRepository.getLedgerNetQuantityByEntryIds([entry.id], businessId),
    ]);
    const quantityAdjusted = adjustmentTotals.get(entry.id) ?? "0";
    const quantityPurchased = String(entry.quantity);
    const actualQuantity = ledgerNet.get(entry.id) ?? "0";
    const quantitySold = (
      parseFloat(quantityPurchased) +
      parseFloat(quantityAdjusted) -
      parseFloat(actualQuantity)
    ).toFixed(2);
    return {
      entry,
      computed: { quantityPurchased, quantityAdjusted, quantitySold, actualQuantity },
    };
  }

  async updateStockEntry(
    entryId: number,
    businessId: number,
    updates: z.infer<typeof UpdateStockEntrySchema>,
    userId: number,
    actorRole?: string
  ) {
    const existing = await stockEntryRepository.getByIdAndBusiness(entryId, businessId);
    if (!existing) throw new ApiError(404, "Stock entry not found", { code: ErrorCode.NOT_FOUND });

    await this.assertOwnSupplier(updates.supplierId, businessId);
    const existingPurchaseDate = existing.purchase_date;

    const updated = await stockEntryRepository.updateByIdAndBusiness(entryId, businessId, {
      purchaseDate:
        updates.purchaseDate !== undefined ? updates.purchaseDate : existingPurchaseDate,
      sellingPrice:
        updates.sellingPrice !== undefined ? updates.sellingPrice : existing.selling_price,
      purchasePrice:
        updates.purchasePrice !== undefined ? updates.purchasePrice : existing.purchase_price,
      supplierId: updates.supplierId !== undefined ? updates.supplierId : existing.supplier_id,
    });
    if (!updated) throw new ApiError(404, "Stock entry not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "STOCK_ENTRY",
      entryId,
      {
        itemId: existing.item_id,
        changes: updates,
      },
      actorRole
    );

    return updated;
  }

  async listStockEntriesByItem(itemId: number, businessId: number) {
    const item = await itemRepository.getItemByIdAndBusiness(itemId, businessId);
    if (!item) throw new ApiError(404, "Item not found", { code: ErrorCode.NOT_FOUND });
    const entries = await stockEntryRepository.listByItem(itemId, businessId);
    const entryIds = entries.map((e) => e.id);
    const [adjustmentTotals, ledgerNet] =
      entryIds.length > 0
        ? await Promise.all([
            stockEntryRepository.getAdjustmentTotalsByEntryIds(entryIds, businessId),
            stockEntryRepository.getLedgerNetQuantityByEntryIds(entryIds, businessId),
          ])
        : [new Map<number, string>(), new Map<number, string>()];
    return entries.map((e) => {
      const quantityPurchased = String(e.quantity);
      const quantityAdjusted = adjustmentTotals.get(e.id) ?? "0";
      const actualQuantity = ledgerNet.get(e.id) ?? "0";
      const quantitySold = (
        parseFloat(quantityPurchased) +
        parseFloat(quantityAdjusted) -
        parseFloat(actualQuantity)
      ).toFixed(2);
      return {
        entry: e,
        computed: { quantityPurchased, quantityAdjusted, quantitySold, actualQuantity },
      };
    });
  }

  async listStockEntriesWithItemDetails(
    businessId: number,
    opts: { itemId?: number; categoryId?: number; search?: string; limit?: number; offset?: number }
  ) {
    return stockEntryRepository.listByBusinessWithItemDetails(businessId, opts);
  }

  async createCategory(
    businessId: number,
    userId: number,
    data: z.infer<typeof CategorySchema>,
    actorRole?: string
  ) {
    const name = data.name.trim();
    const existing = await categoryRepository.findByNameAndBusiness(name, businessId);
    if (existing) {
      throw new ApiError(409, "Category with this name already exists", {
        code: ErrorCode.CONFLICT,
      });
    }
    const category = await categoryRepository.createCategory({ businessId, name });
    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "CATEGORY",
      category.id,
      { name },
      actorRole
    );
    return category;
  }

  async listCategories(businessId: number, opts?: { search?: string; limit?: number }) {
    return categoryRepository.listByBusiness(businessId, opts);
  }

  async getCategory(categoryId: number, businessId: number) {
    const category = await categoryRepository.getByIdAndBusiness(categoryId, businessId);
    if (!category) throw new ApiError(404, "Category not found", { code: ErrorCode.NOT_FOUND });
    return category;
  }

  async updateCategory(
    categoryId: number,
    businessId: number,
    userId: number,
    data: z.infer<typeof CategorySchema>,
    actorRole?: string
  ) {
    const category = await categoryRepository.getByIdAndBusiness(categoryId, businessId);
    if (!category) throw new ApiError(404, "Category not found", { code: ErrorCode.NOT_FOUND });
    const name = data.name.trim();
    const existing = await categoryRepository.findByNameAndBusiness(name, businessId);
    if (existing && existing.id !== categoryId) {
      throw new ApiError(409, "Category with this name already exists", {
        code: ErrorCode.CONFLICT,
      });
    }
    const updated = await categoryRepository.update(categoryId, { name });
    if (!updated) throw new ApiError(404, "Category not found", { code: ErrorCode.NOT_FOUND });
    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "CATEGORY",
      categoryId,
      { name },
      actorRole
    );
    return updated;
  }

  async deleteCategory(categoryId: number, businessId: number, userId: number, actorRole?: string) {
    const category = await categoryRepository.getByIdAndBusiness(categoryId, businessId);
    if (!category) throw new ApiError(404, "Category not found", { code: ErrorCode.NOT_FOUND });
    await categoryRepository.delete(categoryId);
    await auditService.logAction(
      businessId,
      userId,
      "DELETE",
      "CATEGORY",
      categoryId,
      undefined,
      actorRole
    );
    return category;
  }
}

export const inventoryService = new InventoryService();

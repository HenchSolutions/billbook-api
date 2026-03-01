import { InferSelectModel } from "drizzle-orm";
import { categories, items, stockEntries, stockLedger } from "../db/schema/index.js";

// Item master, Category & Stock Entry Response DTOs

type ItemRow = InferSelectModel<typeof items>;
type CategoryRow = InferSelectModel<typeof categories>;
type StockLedgerRow = InferSelectModel<typeof stockLedger>;
type StockEntryRow = InferSelectModel<typeof stockEntries>;

export interface ItemResponseDto {
  id: number;
  businessId: number;
  name: string;
  type: string;
  hsnCode: string | null;
  sacCode: string | null;
  categoryId: number | null;
  categoryName: string | null;
  unit: string;
  description: string | null;
  isTaxable: boolean;
  taxType: string | null;
  cgstRate: string | null;
  sgstRate: string | null;
  igstRate: string | null;
  otherTaxName: string | null;
  otherTaxRate: string | null;
  minStockThreshold: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CategoryResponseDto {
  id: number;
  businessId: number;
  name: string;
}

export interface ItemDetailResponseDto extends ItemResponseDto {
  currentStock: number;
}

export interface ItemListResponseDto {
  items: ItemResponseDto[];
  count: number;
  total: number;
}

export interface StockEntryResponseDto {
  id: number;
  businessId: number;
  itemId: number;
  purchaseDate: string;
  quantity: string;
  sellingPrice: string | null;
  purchasePrice: string | null;
  supplierId: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface StockListItemDto {
  itemId: number;
  itemName: string;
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
}

export interface StockListResponseDto {
  stock: StockListItemDto[];
  count: number;
  total: number;
  summary: {
    totalStockValue: string;
    lowStockCount: number;
  };
}

export interface StockMovementResponseDto {
  id: number;
  businessId: number;
  itemId: number;
  movementType: string;
  quantity: string;
  referenceId: number | null;
  referenceType: string | null;
  notes: string | null;
  createdBy: number | null;
  createdAt: Date;
}

export interface StockLedgerResponseDto {
  ledger: StockMovementResponseDto[];
  count: number;
}

export function toItemResponseDto(item: ItemRow, categoryName?: string | null): ItemResponseDto {
  return {
    id: item.id,
    businessId: item.business_id,
    name: item.name,
    type: item.type,
    hsnCode: item.hsn_code,
    sacCode: item.sac_code,
    categoryId: item.category_id,
    categoryName: categoryName ?? null,
    unit: item.unit,
    description: item.description,
    isTaxable: item.is_taxable,
    taxType: item.tax_type,
    cgstRate: item.cgst_rate,
    sgstRate: item.sgst_rate,
    igstRate: item.igst_rate,
    otherTaxName: item.other_tax_name,
    otherTaxRate: item.other_tax_rate,
    minStockThreshold: item.min_stock_threshold,
    deletedAt: item.deleted_at,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
  };
}

export function toCategoryResponseDto(cat: CategoryRow): CategoryResponseDto {
  return {
    id: cat.id,
    businessId: cat.business_id,
    name: cat.name,
  };
}

export function toStockEntryResponseDto(row: StockEntryRow): StockEntryResponseDto {
  const purchaseDate =
    typeof row.purchase_date === "string"
      ? row.purchase_date
      : (row.purchase_date as Date).toISOString().slice(0, 10);
  return {
    id: row.id,
    businessId: row.business_id,
    itemId: row.item_id,
    purchaseDate,
    quantity: row.quantity,
    sellingPrice: row.selling_price,
    purchasePrice: row.purchase_price,
    supplierId: row.supplier_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toItemDetailResponseDto(
  item: ItemRow,
  currentStock: number,
  categoryName?: string | null
): ItemDetailResponseDto {
  return {
    ...toItemResponseDto(item, categoryName),
    currentStock,
  };
}

export function toStockMovementResponseDto(movement: StockLedgerRow): StockMovementResponseDto {
  return {
    id: movement.id,
    businessId: movement.business_id,
    itemId: movement.item_id,
    movementType: movement.movement_type,
    quantity: movement.quantity,
    referenceId: movement.reference_id,
    referenceType: movement.reference_type,
    notes: movement.notes,
    createdBy: movement.created_by,
    createdAt: movement.created_at,
  };
}

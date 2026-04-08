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
  itemCode: string;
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
  /** Inactive items appear only in item list; excluded from stock, invoices, dropdowns. */
  isActive: boolean;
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
  /** ADD_STOCK = created via add-stock API; PURCHASE_INVOICE = batch from a finalized purchase bill. */
  entrySource: "ADD_STOCK" | "PURCHASE_INVOICE";
  purchaseDate: string;
  quantity: string;
  sellingPrice: string | null;
  purchasePrice: string | null;
  supplierId: number | null;
  /** Same as quantity (purchased for this batch). Present for parity with item-level stock list. */
  quantityPurchased: string;
  /** Net adjustment attributed to this batch (ADJUSTMENT movements with reference_type STOCK_ENTRY). */
  quantityAdjusted: string;
  /** Net units out of this batch: quantity + quantityAdjusted − actualQuantity (actualQuantity = sum of ledger rows for this batch). */
  quantitySold: string;
  /** On-hand in this batch: SUM(stock_ledger.quantity) for reference_type STOCK_ENTRY and this batch id. */
  actualQuantity: string;
  createdAt: Date;
  updatedAt: Date;
}

/** Stock entry with item and category details for stock-wise list (each batch as a row). */
export interface StockEntryWithItemDto extends Omit<
  StockEntryResponseDto,
  "quantityPurchased" | "quantityAdjusted" | "quantitySold" | "actualQuantity"
> {
  item: ItemResponseDto;
  itemName: string;
  hsnCode: string | null;
  sacCode: string | null;
  isTaxable: boolean;
  taxType: string | null;
  cgstRate: string | null;
  sgstRate: string | null;
  igstRate: string | null;
  otherTaxName: string | null;
  otherTaxRate: string | null;
  /** STOCK = batch/inventory; SERVICE = rate entry. */
  itemType: "STOCK" | "SERVICE";
  unit: string;
  categoryId: number | null;
  categoryName: string | null;
  supplierName: string | null;
  supplierIsActive: boolean | null;
  /** Null for SERVICE (no inventory). */
  quantityPurchased: string | null;
  quantityAdjusted: string | null;
  quantitySold: string | null;
  actualQuantity: string | null;
}

export interface StockListItemDto {
  item: ItemResponseDto;
  itemId: number;
  itemName: string;
  hsnCode: string | null;
  sacCode: string | null;
  isTaxable: boolean;
  taxType: string | null;
  cgstRate: string | null;
  sgstRate: string | null;
  igstRate: string | null;
  otherTaxName: string | null;
  otherTaxRate: string | null;
  /** STOCK = inventory item; SERVICE = rate/price entry (no quantity). */
  itemType: "STOCK" | "SERVICE";
  unit: string;
  categoryId: number | null;
  categoryName: string | null;
  minStockThreshold: string | null;
  /** Null for SERVICE (no inventory). */
  quantityPurchased: string | null;
  quantityAdjusted: string | null;
  quantitySold: string | null;
  actualQuantity: string | null;
  /** Value at selling price. Null for SERVICE. */
  stockValue: string | null;
  purchasedValue: string | null;
  /** Null for SERVICE. */
  isLowStock: boolean | null;
  stockEntriesCount: number;
  /** Selling price per unit for SERVICE (e.g. rate per hr). Null for STOCK. */
  defaultRate: string | null;
  supplierId: number | null;
  supplierName: string | null;
  supplierIsActive: boolean | null;
}

/** Stock Value summary: totals over all matching STOCK items. */
export interface StockValueSummaryDto {
  totalItems: number;
  totalQuantity: string;
  totalAmount: string;
  totalPurchasedValue: string;
}

/** Low Stock summary: items below minimum stock level. */
export interface LowStockSummaryDto {
  totalItems: number;
  totalQuantity: string;
}

export interface StockListResponseDto {
  stock: StockListItemDto[];
  count: number;
  total: number;
  summary: {
    stockValue: StockValueSummaryDto;
    lowStock: LowStockSummaryDto;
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
    itemCode: item.item_code,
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
    isActive: item.is_active,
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

export type StockEntryComputed = {
  quantityPurchased?: string;
  quantityAdjusted?: string;
  quantitySold?: string;
  actualQuantity?: string;
};

export function toStockEntryResponseDto(
  row: StockEntryRow,
  computed?: StockEntryComputed
): StockEntryResponseDto {
  const purchaseDate =
    typeof row.purchase_date === "string"
      ? row.purchase_date
      : (row.purchase_date as Date).toISOString().slice(0, 10);
  const quantityPurchased = computed?.quantityPurchased ?? String(row.quantity);
  const quantityAdjusted = computed?.quantityAdjusted ?? "0";
  const quantitySold = computed?.quantitySold ?? "0";
  const actualQuantity =
    computed?.actualQuantity ??
    (
      parseFloat(quantityPurchased) +
      parseFloat(quantityAdjusted) -
      parseFloat(quantitySold)
    ).toFixed(2);
  return {
    id: row.id,
    businessId: row.business_id,
    itemId: row.item_id,
    entrySource: row.entry_source ?? "ADD_STOCK",
    purchaseDate,
    quantity: row.quantity,
    sellingPrice: row.selling_price,
    purchasePrice: row.purchase_price,
    supplierId: row.supplier_id,
    quantityPurchased,
    quantityAdjusted,
    quantitySold,
    actualQuantity,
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

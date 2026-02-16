import { InferSelectModel } from "drizzle-orm";
import { products, stockLedger } from "../db/schema/index.js";

// Inventory / Product Response DTOs

type ProductRow = InferSelectModel<typeof products>;
type StockLedgerRow = InferSelectModel<typeof stockLedger>;

export interface ProductResponseDto {
  id: number;
  businessId: number;
  name: string;
  type: string;
  hsnCode: string | null;
  sacCode: string | null;
  unit: string;
  description: string | null;
  sellingPrice: string | null;
  purchasePrice: string | null;
  cgstRate: string | null;
  sgstRate: string | null;
  igstRate: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ProductDetailResponseDto extends ProductResponseDto {
  currentStock: number;
}

export interface ProductListResponseDto {
  products: ProductResponseDto[];
  count: number;
}

export interface StockReportItemResponseDto {
  productId: number;
  productName: string;
  currentStock: number;
}

export interface StockReportResponseDto {
  stock: StockReportItemResponseDto[];
  count: number;
}

export interface StockMovementResponseDto {
  id: number;
  businessId: number;
  productId: number;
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

// Mapper functions

export function toProductResponseDto(product: ProductRow): ProductResponseDto {
  return {
    id: product.id,
    businessId: product.business_id,
    name: product.name,
    type: product.type,
    hsnCode: product.hsn_code,
    sacCode: product.sac_code,
    unit: product.unit,
    description: product.description,
    sellingPrice: product.selling_price,
    purchasePrice: product.purchase_price,
    cgstRate: product.cgst_rate,
    sgstRate: product.sgst_rate,
    igstRate: product.igst_rate,
    deletedAt: product.deleted_at,
    createdAt: product.created_at,
    updatedAt: product.updated_at,
  };
}

export function toProductDetailResponseDto(
  product: ProductRow,
  currentStock: number
): ProductDetailResponseDto {
  return {
    ...toProductResponseDto(product),
    currentStock,
  };
}

export function toStockMovementResponseDto(movement: StockLedgerRow): StockMovementResponseDto {
  return {
    id: movement.id,
    businessId: movement.business_id,
    productId: movement.product_id,
    movementType: movement.movement_type,
    quantity: movement.quantity,
    referenceId: movement.reference_id,
    referenceType: movement.reference_type,
    notes: movement.notes,
    createdBy: movement.created_by,
    createdAt: movement.created_at,
  };
}

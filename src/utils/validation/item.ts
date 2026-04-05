import { z } from "zod";
import { ITEM_TAX_TYPES, ITEM_TYPES } from "../../constants/index.js";
import {
  limitQuery,
  MAX_STOCK_ADJUSTMENT_QUANTITY,
  moneyString,
  offsetQuery,
  optionalNumericQuery,
  positiveMoneyString,
  rateString,
} from "./common.js";

export const ItemSchema = z.object({
  name: z.string().min(1, "Item name is required"),
  type: z.enum(ITEM_TYPES),
  hsnCode: z.string().max(8).optional().nullable(),
  sacCode: z.string().max(6).optional().nullable(),
  categoryId: z.number().int().positive().optional().nullable(),
  unit: z.string().max(50).default("nos"),
  description: z.string().optional().nullable(),
  isTaxable: z.boolean().default(true),
  taxType: z.enum(ITEM_TAX_TYPES).default("GST"),
  cgstRate: rateString("cgstRate").default("0"),
  sgstRate: rateString("sgstRate").default("0"),
  igstRate: rateString("igstRate").default("0"),
  otherTaxName: z.string().max(100).optional().nullable(),
  otherTaxRate: rateString("otherTaxRate").optional().default("0"),
  minStockThreshold: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Must be a non-negative decimal string")
    .refine((v) => parseFloat(v) >= 0, { message: "Min stock threshold must be >= 0" })
    .optional()
    .nullable(),
  isActive: z.boolean().optional(),
});

export const CategorySchema = z.object({
  name: z.string().min(1, "Category name is required").max(100),
});

export const UnitSchema = z.object({
  value: z.string().min(1, "Unit value is required").max(50).trim(),
  label: z.string().min(1, "Unit label is required").max(100).trim(),
  type: z.enum(ITEM_TYPES),
});
export const UpdateUnitSchema = UnitSchema.partial();

export const StockEntrySchema = z.object({
  itemId: z.number().int().positive(),
  purchaseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
    .optional(),
  quantity: positiveMoneyString("quantity")
    .refine((v) => parseFloat(v) > 0, { message: "Quantity must be greater than zero" })
    .optional(),
  sellingPrice: positiveMoneyString("sellingPrice").optional(),
  purchasePrice: positiveMoneyString("purchasePrice").optional(),
  supplierId: z.number().int().positive().optional().nullable(),
});

export const UpdateStockEntrySchema = z
  .object({
    purchaseDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
      .optional(),
    sellingPrice: positiveMoneyString("sellingPrice").optional().nullable(),
    purchasePrice: positiveMoneyString("purchasePrice").optional().nullable(),
    supplierId: z.number().int().positive().optional().nullable(),
  })
  .refine(
    (data) =>
      data.purchaseDate !== undefined ||
      data.sellingPrice !== undefined ||
      data.purchasePrice !== undefined ||
      data.supplierId !== undefined,
    { message: "At least one field must be provided" }
  );

export const StockAdjustmentSchema = z.object({
  quantity: moneyString("quantity")
    .refine((v) => parseFloat(v) !== 0, { message: "Adjustment quantity must not be zero" })
    .refine((v) => Math.abs(parseFloat(v)) <= MAX_STOCK_ADJUSTMENT_QUANTITY, {
      message: `Adjustment quantity must not exceed ±${MAX_STOCK_ADJUSTMENT_QUANTITY}`,
    }),
  reason: z.string().min(1, "Reason is required for stock adjustments"),
  /** Required: adjustment is always applied to a specific batch so batch and item stock stay aligned. */
  stockEntryId: z.number().int().positive(),
});

export const ListItemsQuerySchema = z.object({
  categoryId: optionalNumericQuery,
  search: z.string().optional(),
  limit: limitQuery(50, 200),
  offset: offsetQuery,
  includeInactive: z
    .string()
    .optional()
    .default("")
    .transform((s) => s === "true" || s === "1"),
});

export const ListStockQuerySchema = z.object({
  categoryId: optionalNumericQuery,
  search: z.string().optional(),
  limit: limitQuery(50, 200),
  offset: offsetQuery,
});

export const ListStockEntriesQuerySchema = z.object({
  itemId: optionalNumericQuery,
  categoryId: optionalNumericQuery,
  search: z.string().optional(),
  limit: limitQuery(50, 200),
  offset: offsetQuery,
});

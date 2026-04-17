import type { InferSelectModel } from "drizzle-orm";
import {
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
} from "../constants/index.js";
import { invoiceItems } from "../db/schema/index.js";

export type InvoiceItemRow = InferSelectModel<typeof invoiceItems>;

export type StockItemRow = { id: number; name: string; type: string };

/** Tax-related fields from item / line for GST calculation. */
export type ItemTaxSource = {
  is_taxable: boolean | null;
  cgst_rate: string | null;
  sgst_rate: string | null;
  igst_rate: string | null;
};

export type StockEntryWithItemRow = {
  entryId: number;
  itemId: number;
  itemName: string;
  itemType: string;
  itemHsnCode: string | null;
  itemSacCode: string | null;
  itemIsTaxable: boolean | null;
  itemCgstRate: string | null;
  itemSgstRate: string | null;
  itemIgstRate: string | null;
  sellingPrice: string | null;
};

export type ReturnLineForValidation = {
  quantity: string;
  stockEntryId: number | null;
  sourceInvoiceItemId: number | null;
  /** Return line catalog link; required when source line is a STOCK item (purchase return → inventory). */
  itemId: number | null;
};

export type SourceInvoiceType =
  | typeof INVOICE_TYPE_SALE_INVOICE
  | typeof INVOICE_TYPE_PURCHASE_INVOICE;

export type ReturnInvoiceType =
  | typeof INVOICE_TYPE_SALE_RETURN
  | typeof INVOICE_TYPE_PURCHASE_RETURN;

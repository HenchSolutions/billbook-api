import { db } from "../db/client.js";
import { businessSettings } from "../db/schema/index.js";

/** Transaction client from `db.transaction(...)`. */
export type BusinessSettingsTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type BusinessSettingsRow = typeof businessSettings.$inferSelect;

export type BusinessSettingsPatch = Partial<{
  default_due_days: number | null;
  default_selling_price_margin_percent: string | null;
  invoice_prefix: string | null;
  invoice_sequence_start: number | null;
  sale_return_prefix: string | null;
  sale_return_sequence_start: number | null;
  purchase_invoice_prefix: string | null;
  purchase_invoice_sequence_start: number | null;
  purchase_return_prefix: string | null;
  purchase_return_sequence_start: number | null;
  receipt_prefix: string | null;
  receipt_sequence_start: number | null;
  payment_prefix: string | null;
  payment_sequence_start: number | null;
  financial_year_start_month: number | null;
}>;

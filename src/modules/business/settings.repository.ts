import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { businessSettings } from "../../db/schema/index.js";

/** Transaction client from `db.transaction(...)`. */
export type BusinessSettingsTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** Insert default INV/REC/PAY row (signup or backfill). Idempotent if caller checks existence. */
export async function seedDefaultBusinessSettings(
  tx: BusinessSettingsTx,
  businessId: number,
  financialYearStartMonth: number
): Promise<void> {
  await tx.insert(businessSettings).values({
    business_id: businessId,
    invoice_prefix: "INV",
    invoice_sequence_start: 1,
    sale_return_prefix: "SR",
    sale_return_sequence_start: 1,
    purchase_invoice_prefix: "PINV",
    purchase_invoice_sequence_start: 1,
    purchase_return_prefix: "PRT",
    purchase_return_sequence_start: 1,
    receipt_prefix: "REC",
    receipt_sequence_start: 1,
    payment_prefix: "PAY",
    payment_sequence_start: 1,
    default_due_days: null,
    financial_year_start_month: financialYearStartMonth,
  });
}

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

export async function findBusinessSettings(
  businessId: number
): Promise<BusinessSettingsRow | null> {
  const rows = await db
    .select()
    .from(businessSettings)
    .where(eq(businessSettings.business_id, businessId))
    .limit(1);
  return rows[0] ?? null;
}

export async function upsertBusinessSettingsPatch(
  businessId: number,
  patch: BusinessSettingsPatch
): Promise<void> {
  const keys = Object.keys(patch) as (keyof BusinessSettingsPatch)[];
  if (keys.length === 0) return;

  const existing = await findBusinessSettings(businessId);
  const now = new Date();

  if (!existing) {
    await db.insert(businessSettings).values({
      business_id: businessId,
      default_due_days: patch.default_due_days ?? null,
      default_selling_price_margin_percent: patch.default_selling_price_margin_percent ?? null,
      invoice_prefix: patch.invoice_prefix ?? null,
      invoice_sequence_start: patch.invoice_sequence_start ?? null,
      sale_return_prefix: patch.sale_return_prefix ?? null,
      sale_return_sequence_start: patch.sale_return_sequence_start ?? null,
      purchase_invoice_prefix: patch.purchase_invoice_prefix ?? null,
      purchase_invoice_sequence_start: patch.purchase_invoice_sequence_start ?? null,
      purchase_return_prefix: patch.purchase_return_prefix ?? null,
      purchase_return_sequence_start: patch.purchase_return_sequence_start ?? null,
      receipt_prefix: patch.receipt_prefix ?? null,
      receipt_sequence_start: patch.receipt_sequence_start ?? null,
      payment_prefix: patch.payment_prefix ?? null,
      payment_sequence_start: patch.payment_sequence_start ?? null,
      financial_year_start_month: patch.financial_year_start_month ?? null,
      created_at: now,
      updated_at: now,
    });
    return;
  }

  const set: Record<string, unknown> = { updated_at: now };
  for (const k of keys) {
    set[k] = patch[k];
  }
  await db.update(businessSettings).set(set).where(eq(businessSettings.business_id, businessId));
}

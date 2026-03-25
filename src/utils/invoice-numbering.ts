import type { InvoiceType } from "../constants/enums.js";

/** Fields needed to resolve prefix + FY start sequence per invoice type. */
export type InvoiceNumberingSettingsSlice = {
  invoice_prefix: string | null;
  invoice_sequence_start: number | null;
  sale_return_prefix: string | null;
  sale_return_sequence_start: number | null;
  purchase_invoice_prefix: string | null;
  purchase_invoice_sequence_start: number | null;
  purchase_return_prefix: string | null;
  purchase_return_sequence_start: number | null;
};

export function resolveInvoiceNumberingFromSettings(
  settings: InvoiceNumberingSettingsSlice | null | undefined,
  invoiceType: InvoiceType
): { prefix: string; sequenceStart: number } {
  const s = settings;
  switch (invoiceType) {
    case "SALE_INVOICE":
      return {
        prefix: (s?.invoice_prefix ?? "INV").trim() || "INV",
        sequenceStart: s?.invoice_sequence_start ?? 1,
      };
    case "SALE_RETURN":
      return {
        prefix: (s?.sale_return_prefix ?? "SR").trim() || "SR",
        sequenceStart: s?.sale_return_sequence_start ?? 1,
      };
    case "PURCHASE_INVOICE":
      return {
        prefix: (s?.purchase_invoice_prefix ?? "PINV").trim() || "PINV",
        sequenceStart: s?.purchase_invoice_sequence_start ?? 1,
      };
    case "PURCHASE_RETURN":
      return {
        prefix: (s?.purchase_return_prefix ?? "PRT").trim() || "PRT",
        sequenceStart: s?.purchase_return_sequence_start ?? 1,
      };
    default: {
      const _exhaustive: never = invoiceType;
      return _exhaustive;
    }
  }
}

import type { invoices } from "../../db/schema/invoices.schema.js";
import type { parties } from "../../db/schema/parties.schema.js";

type InvoiceRow = typeof invoices.$inferSelect;
type PartyRow = typeof parties.$inferSelect;

function isNonEmptyEmail(v: string | null | undefined): v is string {
  return typeof v === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
}

function isNonEmptyPhone(v: string | null | undefined): v is string {
  if (typeof v !== "string") return false;
  const d = v.replace(/[\s()-]/g, "");
  return d.length >= 10;
}

/**
 * Email for party-facing invoice notifications: party first, then invoice consignee override.
 */
export function resolveInvoicePartyEmail(party: PartyRow, invoice: InvoiceRow): string | null {
  const pe = party.email?.trim();
  if (isNonEmptyEmail(pe)) return pe;
  const ce = invoice.consignee_email?.trim();
  if (isNonEmptyEmail(ce)) return ce;
  return null;
}

/**
 * Phone for WhatsApp-style notifications: party phone, then contact mobile, then consignee phone.
 */
export function resolveInvoicePartyPhone(party: PartyRow, invoice: InvoiceRow): string | null {
  const pp = party.phone?.trim();
  if (isNonEmptyPhone(pp)) return pp;
  const pm = party.contact_person_mobile?.trim();
  if (isNonEmptyPhone(pm)) return pm;
  const cp = invoice.consignee_phone?.trim();
  if (isNonEmptyPhone(cp)) return cp;
  return null;
}

export function resolvePartyGreetingName(party: PartyRow): string {
  const c = party.contact_person_name?.trim();
  if (c) return c;
  return party.name.trim();
}

export function invoiceDocumentLabel(invoiceType: string): string {
  switch (invoiceType) {
    case "SALE_INVOICE":
      return "Tax invoice";
    case "SALE_RETURN":
      return "Sale return (credit note)";
    case "PURCHASE_INVOICE":
      return "Purchase bill";
    case "PURCHASE_RETURN":
      return "Purchase return";
    default:
      return "Invoice";
  }
}

import type { Request } from "express";
import type { InvoiceType } from "../constants/enums.js";
import { ApiError, ErrorCode } from "../constants/index.js";
import {
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
} from "../constants/invoice.js";
import { buildEffectivePageKeys } from "../constants/permissions.js";

export const INVOICE_PAGE_TO_TYPE = {
  "page.invoices.sales": INVOICE_TYPE_SALE_INVOICE,
  "page.invoices.purchases": INVOICE_TYPE_PURCHASE_INVOICE,
  "page.invoices.sales_return": INVOICE_TYPE_SALE_RETURN,
  "page.invoices.purchase_return": INVOICE_TYPE_PURCHASE_RETURN,
} as const satisfies Record<string, InvoiceType>;

export const INVOICE_LANE_PAGE_KEYS = [
  "page.invoices.sales",
  "page.invoices.purchases",
  "page.invoices.sales_return",
  "page.invoices.purchase_return",
] as const;

function isUnrestrictedInvoiceRole(role: string | undefined): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function staffAllowedInvoiceTypes(req: Request): Set<InvoiceType> | "all" {
  const role = req.user?.role;
  if (isUnrestrictedInvoiceRole(role)) return "all";

  const types = new Set<InvoiceType>();
  const pages = buildEffectivePageKeys("STAFF", req.roleGroupStoredKeys ?? []);
  for (const p of pages) {
    const t = INVOICE_PAGE_TO_TYPE[p as keyof typeof INVOICE_PAGE_TO_TYPE];
    if (t) types.add(t);
  }

  return types;
}

export function staffAllowedInvoiceTypesOrNull(req: Request): Set<InvoiceType> | "all" | null {
  const access = staffAllowedInvoiceTypes(req);
  if (access === "all") return "all";
  if (access.size === 0) return null;
  return access;
}

export function assertStaffInvoiceDocumentAccess(
  req: Request,
  invoiceType: InvoiceType | undefined
): void {
  const access = staffAllowedInvoiceTypes(req);
  if (access === "all") return;
  if (access.size === 0) {
    throw new ApiError(403, "No access to invoice documents for this role", {
      code: ErrorCode.FORBIDDEN,
    });
  }
  if (invoiceType == null) return;
  if (!access.has(invoiceType)) {
    throw new ApiError(403, "Not allowed for this invoice document type", {
      code: ErrorCode.FORBIDDEN,
    });
  }
}

import { z } from "zod";
import type { InvoiceType } from "../../constants/enums.js";
import {
  INVOICE_STATUSES,
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
  INVOICE_TYPES,
  isPurchaseDocumentInvoiceType,
  PAYMENT_METHODS,
} from "../../constants/index.js";
import { moneyString, optionalNumericQuery, positiveMoneyString, rateString } from "./common.js";

/**
 * Single line shape for create/update invoice.
 * Sale: `stockEntryId` required (enforced below). `unitPrice` optional (defaults from entry).
 * Purchase: no `stockEntryId` (not supported until purchase→stock integration). `itemName` + `unitPrice` required — stored as sent.
 */
export const InvoiceLineItemInputSchema = z.object({
  stockEntryId: z.number().int().positive().optional(),
  itemId: z.number().int().positive().optional(),
  quantity: positiveMoneyString("quantity"),
  unitPrice: positiveMoneyString("unitPrice").optional(),
  sellingPrice: positiveMoneyString("sellingPrice").optional(),
  discountPercent: rateString("discountPercent").optional().default("0"),
  itemName: z.string().trim().max(2000).optional(),
  hsnCode: z.string().trim().max(20).optional(),
  sacCode: z.string().trim().max(20).optional(),
  isTaxable: z.boolean().optional(),
  cgstRate: rateString("cgstRate").optional(),
  sgstRate: rateString("sgstRate").optional(),
  igstRate: rateString("igstRate").optional(),
  /** SALE_RETURN / PURCHASE_RETURN: original line `invoice_items.id` when using `sourceInvoiceId`. */
  sourceInvoiceItemId: z.number().int().positive().optional(),
});

export type InvoiceLineItemInput = z.infer<typeof InvoiceLineItemInputSchema>;

export function validateInvoiceLineItemsForType(
  invoiceType: InvoiceType,
  rows: InvoiceLineItemInput[]
): z.ZodIssue[] {
  const issues: z.ZodIssue[] = [];
  const isPurchase = isPurchaseDocumentInvoiceType(invoiceType);
  rows.forEach((row, i) => {
    if (!isPurchase) {
      if (row.stockEntryId == null) {
        issues.push({
          code: z.ZodIssueCode.custom,
          message: "stockEntryId is required for sale invoices",
          path: ["items", i, "stockEntryId"],
        });
      }
      if (row.itemId != null && invoiceType === INVOICE_TYPE_SALE_INVOICE) {
        issues.push({
          code: z.ZodIssueCode.custom,
          message:
            "itemId is not used on sale invoices (use stockEntryId). On SALE_RETURN it is allowed to match the source sale line.",
          path: ["items", i, "itemId"],
        });
      }
      if (row.sellingPrice != null) {
        issues.push({
          code: z.ZodIssueCode.custom,
          message: "sellingPrice is only valid on purchase invoice lines",
          path: ["items", i, "sellingPrice"],
        });
      }
      if (invoiceType === INVOICE_TYPE_SALE_INVOICE && row.sourceInvoiceItemId != null) {
        issues.push({
          code: z.ZodIssueCode.custom,
          message: "sourceInvoiceItemId is only valid on SALE_RETURN lines",
          path: ["items", i, "sourceInvoiceItemId"],
        });
      }
    } else {
      if (row.stockEntryId != null && invoiceType !== INVOICE_TYPE_PURCHASE_RETURN) {
        issues.push({
          code: z.ZodIssueCode.custom,
          message:
            "stockEntryId is only supported on PURCHASE_RETURN lines (to match the source purchase batch); omit on PURCHASE_INVOICE",
          path: ["items", i, "stockEntryId"],
        });
      }
      if (!row.itemName?.trim()) {
        issues.push({
          code: z.ZodIssueCode.custom,
          message: "itemName is required for purchase invoice lines",
          path: ["items", i, "itemName"],
        });
      }
      if (row.unitPrice == null) {
        issues.push({
          code: z.ZodIssueCode.custom,
          message: "unitPrice is required for purchase invoice lines",
          path: ["items", i, "unitPrice"],
        });
      }
      if (row.sourceInvoiceItemId != null && invoiceType !== INVOICE_TYPE_PURCHASE_RETURN) {
        issues.push({
          code: z.ZodIssueCode.custom,
          message: "sourceInvoiceItemId is only valid on PURCHASE_RETURN lines",
          path: ["items", i, "sourceInvoiceItemId"],
        });
      }
    }
  });
  return issues;
}

export function parseInvoiceLineItemsForType(
  invoiceType: InvoiceType,
  items: unknown
): InvoiceLineItemInput[] {
  const rows = z.array(InvoiceLineItemInputSchema).min(1).parse(items);
  const issues = validateInvoiceLineItemsForType(invoiceType, rows);
  if (issues.length > 0) {
    throw new z.ZodError(issues);
  }
  return rows;
}

export const InvoiceTypeSchema = z.enum(INVOICE_TYPES);

export const CreateInvoiceSchema = z
  .object({
    partyId: z.number().int().positive(),
    consigneeId: z.number().int().positive().nullable().optional(),
    invoiceType: InvoiceTypeSchema.default(INVOICE_TYPE_SALE_INVOICE),
    invoiceDate: z
      .string()
      .datetime()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
    dueDate: z
      .string()
      .datetime()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .optional(),
    items: z.array(InvoiceLineItemInputSchema).min(1, "At least one item required"),
    discountAmount: positiveMoneyString("discountAmount").optional().default("0"),
    discountPercent: rateString("discountPercent").optional().default("0"),
    roundOffAmount: moneyString("roundOffAmount").optional().default("0"),
    /** Optional document-level margin % (e.g. purchase bills). */
    sellingPriceMarginPercent: positiveMoneyString("sellingPriceMarginPercent").optional(),
    /** SALE_RETURN / PURCHASE_RETURN: optional link to original invoice (enforces quantity caps). */
    sourceInvoiceId: z.number().int().positive().optional(),
    notes: z.string().optional(),
    /** Vendor's original bill no. (free text); only for purchase documents. */
    originalBillNumber: z.string().trim().max(100).optional(),
    /** Vendor's original bill date. */
    originalBillDate: z
      .string()
      .datetime()
      .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
      .optional()
      .nullable(),
    /** Payment terms in days (vendor); informational alongside dueDate. */
    paymentTermsDays: z.number().int().min(0).max(3650).optional().nullable(),
    /** SALE_INVOICE only: which saved business bank account to print on the PDF for payment. */
    businessBankAccountId: z.number().int().positive().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.sourceInvoiceId != null &&
      data.invoiceType !== INVOICE_TYPE_SALE_RETURN &&
      data.invoiceType !== INVOICE_TYPE_PURCHASE_RETURN
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "sourceInvoiceId is only valid when invoiceType is SALE_RETURN or PURCHASE_RETURN",
        path: ["sourceInvoiceId"],
      });
    }
    const hasVendorMeta =
      (data.originalBillNumber?.trim()?.length ?? 0) > 0 ||
      data.originalBillDate != null ||
      data.paymentTermsDays != null;
    if (
      hasVendorMeta &&
      data.invoiceType !== INVOICE_TYPE_PURCHASE_INVOICE &&
      data.invoiceType !== INVOICE_TYPE_PURCHASE_RETURN
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "originalBillNumber, originalBillDate, and paymentTermsDays are only valid for PURCHASE_INVOICE or PURCHASE_RETURN",
        path: ["originalBillNumber"],
      });
    }
    if (data.businessBankAccountId != null && data.invoiceType !== INVOICE_TYPE_SALE_INVOICE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "businessBankAccountId is only valid when invoiceType is SALE_INVOICE",
        path: ["businessBankAccountId"],
      });
    }
    for (const issue of validateInvoiceLineItemsForType(data.invoiceType, data.items)) {
      ctx.addIssue(issue);
    }
  });

export const RecordPaymentSchema = z.object({
  amount: positiveMoneyString("amount").refine((v) => parseFloat(v) > 0, {
    message: "Payment amount must be greater than zero",
  }),
  paymentMethod: z.enum(PAYMENT_METHODS),
  referenceNumber: z.string().optional(),
  notes: z.string().optional(),
});

/** Optional client metadata stored on the communication row (audit). */
export const MarkInvoicePartyNotificationSchema = z.object({
  metadata: z.unknown().optional(),
});

export const CancelInvoiceSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Cancellation reason must be at least 3 characters")
    .max(2000, "Cancellation reason must be at most 2000 characters"),
});

export const UpdateInvoiceSchema = z.object({
  partyId: z.number().int().positive().optional(),
  consigneeId: z.number().int().positive().nullable().optional(),
  invoiceType: InvoiceTypeSchema.optional(),
  invoiceDate: z
    .string()
    .datetime()
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
  dueDate: z
    .string()
    .datetime()
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .nullable()
    .optional(),
  notes: z.string().optional(),
  discountAmount: positiveMoneyString("discountAmount").optional(),
  discountPercent: rateString("discountPercent").optional(),
  roundOffAmount: moneyString("roundOffAmount").optional(),
  sellingPriceMarginPercent: positiveMoneyString("sellingPriceMarginPercent").optional(),
  sourceInvoiceId: z.number().int().positive().nullable().optional(),
  originalBillNumber: z.string().trim().max(100).nullable().optional(),
  originalBillDate: z
    .string()
    .datetime()
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .nullable()
    .optional(),
  paymentTermsDays: z.number().int().min(0).max(3650).nullable().optional(),
  /** SALE_INVOICE only; omit or use null to clear. */
  businessBankAccountId: z.number().int().positive().nullable().optional(),
  /** Same line shape as create invoice; validated against effective invoice type in the service. */
  items: z.array(z.unknown()).min(1, "At least one item required").optional(),
});

export const ListInvoicesQuerySchema = z
  .object({
    page: z.string().regex(/^\d+$/).transform(Number).default("1"),
    pageSize: z.string().regex(/^\d+$/).transform(Number).default("20"),
    status: z.enum(INVOICE_STATUSES).optional(),
    invoiceType: InvoiceTypeSchema.optional(),
    partyId: optionalNumericQuery,
    search: z.string().optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .refine((data) => !(data.startDate && !data.endDate), {
    message: "endDate is required when startDate is provided",
    path: ["endDate"],
  })
  .refine((data) => !(!data.startDate && data.endDate), {
    message: "startDate is required when endDate is provided",
    path: ["startDate"],
  });

/** Query for GET /invoices/next-number (and /next). */
export const NextInvoiceNumberQuerySchema = z.object({
  /** Explicit FY e.g. 2025-2026; if omitted, derived from invoiceDate or today. */
  financialYear: z
    .string()
    .regex(/^\d{4}-\d{4}$/, "Use format YYYY-YYYY e.g. 2025-2026")
    .optional(),
  invoiceDate: z
    .string()
    .datetime()
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
  /** Which document type to preview (uses that type's prefix/sequence from business settings). */
  invoiceType: InvoiceTypeSchema.optional(),
});

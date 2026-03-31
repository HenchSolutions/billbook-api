import { z } from "zod";
import {
  INVOICE_COMMUNICATION_CHANNELS,
  INVOICE_STATUSES,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPES,
  PAYMENT_METHODS,
} from "../../constants/index.js";
import { moneyString, optionalNumericQuery, positiveMoneyString, rateString } from "./common.js";

export const InvoiceItemSchema = z.object({
  stockEntryId: z.number().int().positive(),
  quantity: positiveMoneyString("quantity"),
  unitPrice: positiveMoneyString("unitPrice").optional(),
  discountPercent: rateString("discountPercent").optional().default("0"),
});

export const InvoiceTypeSchema = z.enum(INVOICE_TYPES);

export const CreateInvoiceSchema = z.object({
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
  items: z.array(InvoiceItemSchema).min(1, "At least one item required"),
  discountAmount: positiveMoneyString("discountAmount").optional().default("0"),
  discountPercent: rateString("discountPercent").optional().default("0"),
  roundOffAmount: moneyString("roundOffAmount").optional().default("0"),
  notes: z.string().optional(),
});

export const RecordPaymentSchema = z.object({
  amount: positiveMoneyString("amount").refine((v) => parseFloat(v) > 0, {
    message: "Payment amount must be greater than zero",
  }),
  paymentMethod: z.enum(PAYMENT_METHODS),
  referenceNumber: z.string().optional(),
  notes: z.string().optional(),
});

export const MarkInvoiceCommunicationSchema = z.object({
  channel: z.enum(INVOICE_COMMUNICATION_CHANNELS).default("MANUAL"),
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
  /** When set, replaces all line items and recalculates totals (draft only). */
  items: z.array(InvoiceItemSchema).min(1, "At least one item required").optional(),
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

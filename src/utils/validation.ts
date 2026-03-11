import { z } from "zod";
import {
  BUSINESS_TAX_TYPES,
  INVOICE_COMMUNICATION_CHANNELS,
  INVOICE_STATUSES,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPES,
  ITEM_TAX_TYPES,
  ITEM_TYPES,
  PARTY_TYPES,
  PAYMENT_METHODS,
  REPORT_FORMATS,
} from "../constants/index.js";

// ─── Money validation ───
// WHY: All monetary values must be STRING at API boundaries.
// This prevents floating-point precision loss in JSON parsing
// (e.g. 0.1 + 0.2 !== 0.3 in JS). Numeric inputs are rejected explicitly.
const moneyString = (fieldName: string) =>
  z
    .string({ invalid_type_error: `${fieldName} must be a string, not a number` })
    .regex(
      /^-?\d+(\.\d{1,2})?$/,
      `${fieldName} must be a decimal string with up to 2 decimal places (e.g. "100.50")`
    );

const positiveMoneyString = (fieldName: string) =>
  z
    .string({ invalid_type_error: `${fieldName} must be a string, not a number` })
    .regex(
      /^\d+(\.\d{1,2})?$/,
      `${fieldName} must be a non-negative decimal string with up to 2 decimal places (e.g. "100.50")`
    );

const rateString = (fieldName: string) =>
  z
    .string({ invalid_type_error: `${fieldName} must be a string, not a number` })
    .regex(/^\d+(\.\d{1,2})?$/, `${fieldName} must be a non-negative decimal string (e.g. "18.00")`)
    .refine((v) => parseFloat(v) <= 100, { message: `${fieldName} must be ≤ 100` });

/** Max units allowed in a single stock adjustment. Prevents fat-finger mistakes. */
export const MAX_STOCK_ADJUSTMENT_QUANTITY = 10_000;

/** Max date range allowed for reporting endpoints (in months). */
export const MAX_REPORT_DATE_RANGE_MONTHS = 12;

// ========== AUTH VALIDATION ==========
export const RequestSignupOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain uppercase letter")
    .regex(/[a-z]/, "Password must contain lowercase letter")
    .regex(/[0-9]/, "Password must contain digit"),
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  businessName: z.string().min(1, "Business name is required"),
});

export const VerifySignupOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain uppercase letter")
    .regex(/[a-z]/, "Password must contain lowercase letter")
    .regex(/[0-9]/, "Password must contain digit"),
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  businessName: z.string().min(1, "Business name is required"),
});

export const RequestLoginOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
  organizationCode: z.string().min(1, "Organization code is required"),
});

export const VerifyLoginOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
  organizationCode: z.string().min(1, "Organization code is required"),
});

export const RequestPasswordResetOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  organizationCode: z.string().min(1, "Organization code is required"),
});

export const VerifyPasswordResetOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  organizationCode: z.string().min(1, "Organization code is required"),
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export const ResetPasswordSchema = z.object({
  resetToken: z.string().min(1, "Reset token is required").max(2048, "Reset token too long"),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain uppercase letter")
    .regex(/[a-z]/, "Password must contain lowercase letter")
    .regex(/[0-9]/, "Password must contain digit"),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required").max(2048, "Refresh token too long"),
});

// ========== BUSINESS VALIDATION ==========
export const BusinessProfileSchema = z.object({
  name: z.string().min(1, "Business name is required"),
  country: z.string().min(1, "Country is required").default("India"),
  phone: z.string().optional().nullable(),
  businessType: z.string().optional().nullable(),
  industryType: z.string().optional().nullable(),
  registrationType: z.string().optional().nullable(),
  street: z.string().optional().nullable(),
  area: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  state: z.string().optional().nullable(),
  pincode: z.string().optional().nullable(),
  gstin: z
    .string()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, "Invalid GSTIN format")
    .optional()
    .nullable(),
  pan: z
    .string()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, "Invalid PAN format")
    .optional()
    .nullable(),
  financialYearStart: z.number().min(1).max(12).default(4),
  extraDetails: z
    .array(
      z.object({
        key: z.string().min(1, "Key is required"),
        value: z.string().min(1, "Value is required"),
      })
    )
    .optional()
    .nullable(),
  signatureUrl: z.string().url("Invalid signature URL").optional().nullable(),
  logoUrl: z.string().url("Invalid logo URL").optional().nullable(),
  email: z.string().email().optional().nullable(),
  taxType: z.enum(BUSINESS_TAX_TYPES).default("GST"),
});

// ========== ITEM MASTER VALIDATION ==========
export const ItemSchema = z.object({
  name: z.string().min(1, "Item name is required"),
  type: z.enum(ITEM_TYPES),
  hsnCode: z.string().max(8).optional().nullable(),
  sacCode: z.string().max(6).optional().nullable(),
  categoryId: z.number().int().positive().optional().nullable(),
  /** Measuring unit: e.g. kg (solid), litre (liquid), nos/pcs (pieces). Quantity in stock and on invoices is always in this unit. */
  unit: z.string().max(50).default("nos"),
  description: z.string().optional().nullable(),
  isTaxable: z.boolean().default(true),
  taxType: z.enum(ITEM_TAX_TYPES).default("GST"),
  cgstRate: rateString("cgstRate").default("0"),
  sgstRate: rateString("sgstRate").default("0"),
  igstRate: rateString("igstRate").default("0"),
  otherTaxName: z.string().max(100).optional().nullable(),
  otherTaxRate: rateString("otherTaxRate").optional().default("0"),
  /** Minimum quantity before a low-stock alert is created. Null or omitted = no alert. STOCK items only. */
  minStockThreshold: z
    .string()
    .regex(/^\d+(\.\d{1,2})?$/, "Must be a non-negative decimal string")
    .refine((v) => parseFloat(v) >= 0, { message: "Min stock threshold must be >= 0" })
    .optional()
    .nullable(),
  /** Active/inactive state. Inactive items appear only in item list; excluded from stock, invoices, etc. (PUT only; create defaults to true.) */
  isActive: z.boolean().optional(),
});

// ========== CATEGORY VALIDATION ==========
export const CategorySchema = z.object({
  name: z.string().min(1, "Category name is required").max(100),
});

// ========== UNIT (custom unit for item dropdown) ==========
export const UnitSchema = z.object({
  value: z.string().min(1, "Unit value is required").max(50).trim(),
  label: z.string().min(1, "Unit label is required").max(100).trim(),
  type: z.enum(ITEM_TYPES),
});
export const UpdateUnitSchema = UnitSchema.partial();

// ========== STOCK ENTRY VALIDATION ==========
// Quantity is immutable once created; use adjustments for corrections.
// purchaseDate optional: SERVICE items often omit it; when omitted we default to today.
export const StockEntrySchema = z.object({
  itemId: z.number().int().positive(),
  purchaseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
    .optional(),
  quantity: positiveMoneyString("quantity")
    .refine((v) => parseFloat(v) > 0, {
      message: "Quantity must be greater than zero",
    })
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
    {
      message: "At least one field must be provided",
    }
  );

// ========== PARTY/CUSTOMER VALIDATION ==========
export const PartySchema = z.object({
  name: z.string().min(1, "Party name is required"),
  type: z.enum(PARTY_TYPES).default("CUSTOMER"),
  gstin: z.string().optional().nullable(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  openingBalance: positiveMoneyString("openingBalance").default("0"),
  isActive: z.boolean().optional(),
});

// ========== INVOICE VALIDATION ==========
// WHY: quantity, unitPrice, discountPercent are all strings — no transforms to Number.
// Downstream code uses the money utility for all arithmetic.
export const InvoiceItemSchema = z.object({
  stockEntryId: z.number().int().positive(),
  quantity: positiveMoneyString("quantity"),
  unitPrice: positiveMoneyString("unitPrice").optional(),
  discountPercent: rateString("discountPercent").optional().default("0"),
});

export const InvoiceTypeSchema = z.enum(INVOICE_TYPES);

export const CreateInvoiceSchema = z.object({
  partyId: z.number().int().positive(),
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

// ========== INVOICE COMMUNICATIONS ==========
export const MarkInvoiceCommunicationSchema = z.object({
  channel: z.enum(INVOICE_COMMUNICATION_CHANNELS).default("MANUAL"),
  metadata: z.unknown().optional(),
});

// ========== STOCK ADJUSTMENT ==========
// WHY: Stock adjustments are financially sensitive. Reason is REQUIRED for audit trail.
// Quantity is bounded to prevent accidental fat-finger entries.
// Optional stockEntryId: when item has multiple batches, attribute this adjustment to a specific batch (for audit/display only; total quantity is still item-level).
export const StockAdjustmentSchema = z.object({
  quantity: moneyString("quantity")
    .refine((v) => parseFloat(v) !== 0, { message: "Adjustment quantity must not be zero" })
    .refine((v) => Math.abs(parseFloat(v)) <= MAX_STOCK_ADJUSTMENT_QUANTITY, {
      message: `Adjustment quantity must not exceed ±${MAX_STOCK_ADJUSTMENT_QUANTITY}`,
    }),
  reason: z.string().min(1, "Reason is required for stock adjustments"),
  /** Optional. When provided, this adjustment is attributed to the given stock entry (batch) for audit and ledger display. Quantity is still deducted at item level. */
  stockEntryId: z.number().int().positive().optional(),
});

// ========== CREDIT NOTE VALIDATION ==========
export const CreditNoteSchema = z.object({
  invoiceId: z.number().int().positive(),
  amount: positiveMoneyString("amount").refine((v) => parseFloat(v) > 0, {
    message: 'Amount must be a positive decimal string (e.g. "500.00")',
  }),
  reason: z.string().optional(),
  // Whether this credit note should reverse inventory. Default false in v1;
  // preserved for future stock-return behavior.
  affectsInventory: z.boolean().default(false),
});

// ========== SUBSCRIPTION VALIDATION ==========
export const CreateSubscriptionSchema = z.object({
  planId: z.number().int().positive("planId is required and must be a positive integer"),
});

// ========== INVOICE UPDATE VALIDATION ==========
export const UpdateInvoiceSchema = z.object({
  partyId: z.number().int().positive().optional(),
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
});

export const ListInvoicesQuerySchema = z
  .object({
    page: z.string().regex(/^\d+$/).transform(Number).default("1"),
    pageSize: z.string().regex(/^\d+$/).transform(Number).default("20"),
    status: z.enum(INVOICE_STATUSES).optional(),
    invoiceType: InvoiceTypeSchema.optional(),
    partyId: z.string().regex(/^\d+$/).transform(Number).optional(),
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

// ========== AUDIT VALIDATION ==========
export const AuditActionSchema = z.object({
  action: z.string().min(1, "Action parameter is required"),
});

// ========== PAGINATION ==========
export const PaginationSchema = z.object({
  page: z.string().regex(/^\d+$/).transform(Number).default("1"),
  pageSize: z.string().regex(/^\d+$/).transform(Number).default("20"),
});

export const DateRangeSchema = z
  .object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD"),
  })
  .refine(
    (data) => {
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      // WHY: Unbounded date ranges can cause expensive full-table scans.
      // 12-month max protects DB performance and prevents abuse.
      const diffMs = end.getTime() - start.getTime();
      const diffMonths = diffMs / (1000 * 60 * 60 * 24 * 30.44); // approximate
      return diffMonths <= MAX_REPORT_DATE_RANGE_MONTHS;
    },
    {
      message: `Date range must not exceed ${MAX_REPORT_DATE_RANGE_MONTHS} months`,
      path: ["endDate"],
    }
  )
  .refine((data) => new Date(data.startDate) <= new Date(data.endDate), {
    message: "startDate must be before or equal to endDate",
    path: ["startDate"],
  });

// ========== PARTY STATEMENT ==========
export const PartyStatementQuerySchema = z
  .object({
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD")
      .optional(),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD")
      .optional(),
    format: z.enum(REPORT_FORMATS).optional().default("json"),
  })
  .superRefine((data, ctx) => {
    // Only enforce max range / ordering when BOTH are provided.
    if (data.startDate && data.endDate) {
      const parsed = DateRangeSchema.safeParse({
        startDate: data.startDate,
        endDate: data.endDate,
      });
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          ctx.addIssue(issue);
        }
      }
    }
  });

import { z } from "zod";

// ========== AUTH VALIDATION ==========
export const SignupSchema = z.object({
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

export const LoginSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required"),
});

// ========== BUSINESS VALIDATION ==========
export const BusinessProfileSchema = z.object({
  name: z.string().min(1, "Business name is required"),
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
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  taxType: z.enum(["GST", "NON_GST"]).default("GST"),
  financialYearStart: z.number().min(1).max(12).default(4),
});

// ========== PRODUCT VALIDATION ==========
export const ProductSchema = z.object({
  name: z.string().min(1, "Product name is required"),
  type: z.enum(["STOCK", "SERVICE"]),
  hsnCode: z.string().max(8).optional(),
  sacCode: z.string().max(6).optional(),
  unit: z.string().default("nos"),
  description: z.string().optional(),
  sellingPrice: z.number().nonnegative().optional(),
  purchasePrice: z.number().nonnegative().optional(),
  cgstRate: z.number().min(0).max(100).default(0),
  sgstRate: z.number().min(0).max(100).default(0),
  igstRate: z.number().min(0).max(100).default(0),
});

// ========== PARTY/CUSTOMER VALIDATION ==========
export const PartySchema = z.object({
  name: z.string().min(1, "Party name is required"),
  type: z.enum(["CUSTOMER", "SUPPLIER"]).default("CUSTOMER"),
  gstin: z.string().optional().nullable(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  openingBalance: z
    .string()
    .regex(/^\d+(\.\d{2})?$/)
    .default("0"),
});

// ========== INVOICE VALIDATION ==========
export const InvoiceItemSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z
    .string()
    .regex(/^\d+(\.\d{2})?$/)
    .transform(Number),
  unitPrice: z.string().regex(/^[0-9]+(\.[0-9]{2})?$/),
  discountPercent: z
    .string()
    .regex(/^\d+(\.\d{2})?$/)
    .transform(Number)
    .optional()
    .default("0"),
});

export const CreateInvoiceSchema = z.object({
  partyId: z.number().int().positive(),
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
  discountAmount: z
    .string()
    .regex(/^[0-9]+(\.[0-9]{2})?$/)
    .optional()
    .default("0"),
  discountPercent: z
    .string()
    .regex(/^\d+(\.\d{2})?$/)
    .transform(Number)
    .optional()
    .default("0"),
  notes: z.string().optional(),
});

export const RecordPaymentSchema = z.object({
  amount: z.string().regex(/^[0-9]+(\.[0-9]{2})?$/),
  paymentMethod: z.enum(["CASH", "CHEQUE", "UPI", "BANK_TRANSFER", "CARD"]),
  referenceNumber: z.string().optional(),
  notes: z.string().optional(),
});

// ========== STOCK ADJUSTMENT ==========
export const StockAdjustmentSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.string().regex(/^-?\d+(\.\d{2})?$/),
  reason: z.string().optional(),
});

// ========== CREDIT NOTE VALIDATION ==========
export const CreditNoteSchema = z.object({
  invoiceId: z.number().int().positive(),
  amount: z.string().refine((v) => !isNaN(parseFloat(v)) && parseFloat(v) > 0, {
    message: "Amount must be a positive number string",
  }),
  reason: z.string().optional(),
});

// ========== SUBSCRIPTION VALIDATION ==========
export const CreateSubscriptionSchema = z.object({
  planId: z.number().int().positive("planId is required and must be a positive integer"),
});

// ========== INVOICE UPDATE VALIDATION ==========
export const UpdateInvoiceSchema = z.object({
  partyId: z.number().int().positive().optional(),
  invoiceDate: z
    .string()
    .datetime()
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
  dueDate: z
    .string()
    .datetime()
    .or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/))
    .optional(),
  notes: z.string().optional(),
  discountAmount: z
    .string()
    .regex(/^[0-9]+(\.[0-9]{2})?$/)
    .optional(),
  discountPercent: z
    .string()
    .regex(/^\d+(\.\d{2})?$/)
    .optional(),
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

export const DateRangeSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

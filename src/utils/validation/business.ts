import { z } from "zod";
import { BUSINESS_TAX_TYPES } from "../../constants/index.js";
import { StrongPasswordSchema } from "./auth.js";
import { MAX_REPORT_DATE_RANGE_MONTHS } from "./common.js";

export const BusinessTypeValueSchema = z.object({
  name: z.string().min(1, "Name is required").max(100).trim(),
});

const ALLOWED_TRANSFER_MODES = ["NEFT", "RTGS", "IMPS", "UPI"] as const;

function normalizeNullableTextInput(value: unknown): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

const BusinessProfileInputSchema = z
  .object({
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
    accountHolderName: z.preprocess(
      normalizeNullableTextInput,
      z.string().max(200).nullable().optional()
    ),
    bankAccountNumber: z.preprocess(
      normalizeNullableTextInput,
      z
        .string()
        .regex(/^\d{6,34}$/, "bankAccountNumber must be 6 to 34 digits")
        .nullable()
        .optional()
    ),
    confirmAccountNumber: z.preprocess(
      normalizeNullableTextInput,
      z
        .string()
        .regex(/^\d{6,34}$/, "confirmAccountNumber must be 6 to 34 digits")
        .nullable()
        .optional()
    ),
    bankName: z.preprocess(normalizeNullableTextInput, z.string().max(200).nullable().optional()),
    branchName: z.preprocess(normalizeNullableTextInput, z.string().max(200).nullable().optional()),
    ifscCode: z.preprocess(
      normalizeNullableTextInput,
      z
        .string()
        .regex(/^[A-Za-z0-9]{11}$/, "ifscCode must be exactly 11 alphanumeric characters")
        .transform((value) => value.toUpperCase())
        .nullable()
        .optional()
    ),
    bankCity: z.preprocess(normalizeNullableTextInput, z.string().max(100).nullable().optional()),
    bankState: z.preprocess(normalizeNullableTextInput, z.string().max(100).nullable().optional()),
    transferModes: z
      .array(z.string())
      .optional()
      .nullable()
      .transform((modes) => {
        if (!modes) return modes;
        const normalized = modes.map((mode) => mode.trim().toUpperCase());
        return Array.from(new Set(normalized));
      })
      .refine(
        (modes) =>
          !modes ||
          modes.every((mode) => (ALLOWED_TRANSFER_MODES as readonly string[]).includes(mode)),
        {
          message: "transferModes can only include NEFT, RTGS, IMPS, UPI",
        }
      ),
    taxType: z.enum(BUSINESS_TAX_TYPES).default("GST"),
  })
  .superRefine((data, ctx) => {
    if (data.confirmAccountNumber && !data.bankAccountNumber) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmAccountNumber"],
        message: "confirmAccountNumber requires bankAccountNumber",
      });
      return;
    }

    if (
      data.bankAccountNumber &&
      data.confirmAccountNumber &&
      data.bankAccountNumber !== data.confirmAccountNumber
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmAccountNumber"],
        message: "bankAccountNumber and confirmAccountNumber must match",
      });
    }
  });

export const BusinessProfileSchema = BusinessProfileInputSchema.transform(
  ({ confirmAccountNumber: _confirmAccountNumber, ...rest }) => rest
);

/** OWNER creates staff. Password required for new users and reactivating inactive STAFF; optional when linking an existing BillBook user who is not yet in this business. */
export const CreateStaffSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  password: StrongPasswordSchema.optional(),
  firstName: z.string().min(1).max(100).trim().optional(),
  lastName: z.string().min(1).max(100).trim().optional(),
  roleGroupId: z.number().int().positive("roleGroupId is required"),
});

export const UpdateStaffMembershipSchema = z
  .object({
    isActive: z.boolean().optional(),
    roleGroupId: z.number().int().positive().optional(),
  })
  .refine((d) => d.isActive !== undefined || d.roleGroupId !== undefined, {
    message: "Provide isActive and/or roleGroupId",
  });

/**
 * GET /business/dashboard — optional `filter`, or `startDate`+`endDate` for a custom KPI period (same max span as registers).
 * Date range overrides `filter` for period totals when both dates are present.
 */
export const BusinessDashboardQuerySchema = z
  .object({
    /** `custom` is accepted when the client echoes API-style filters; requires `startDate` + `endDate`. */
    filter: z.enum(["monthly", "overall", "custom"]).optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD")
      .optional(),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD")
      .optional(),
  })
  .refine((data) => data.filter !== "custom" || (!!data.startDate && !!data.endDate), {
    message: "startDate and endDate are required when filter is custom",
    path: ["startDate"],
  })
  .refine(
    (data) => {
      const hasStart = !!data.startDate;
      const hasEnd = !!data.endDate;
      return hasStart === hasEnd;
    },
    { message: "startDate and endDate must be provided together", path: ["startDate"] }
  )
  .refine(
    (data) => {
      if (!data.startDate || !data.endDate) return true;
      return new Date(data.startDate) <= new Date(data.endDate);
    },
    { message: "startDate must be before or equal to endDate", path: ["startDate"] }
  )
  .refine(
    (data) => {
      if (!data.startDate || !data.endDate) return true;
      const diffMs = new Date(data.endDate).getTime() - new Date(data.startDate).getTime();
      const diffMonths = diffMs / (1000 * 60 * 60 * 24 * 30.44);
      return diffMonths <= MAX_REPORT_DATE_RANGE_MONTHS;
    },
    {
      message: `Date range must not exceed ${MAX_REPORT_DATE_RANGE_MONTHS} months`,
      path: ["endDate"],
    }
  );

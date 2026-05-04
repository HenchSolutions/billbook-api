import { z } from "zod";
import { DateRangeSchema, limitQuery, offsetQuery } from "./common.js";

export const ListAdminBusinessesQuerySchema = z.object({
  limit: limitQuery(50, 500),
  offset: offsetQuery,
});

/** Platform-wide transaction register (`business_transactions`), excluding the reserved admin org. */
export const ListAdminTransactionsQuerySchema = DateRangeSchema.and(
  z.object({
    limit: limitQuery(2000, 5000),
    offset: offsetQuery,
    businessId: z.preprocess(
      (v) => (v === "" || v === undefined ? undefined : v),
      z.coerce.number().int().positive().optional()
    ),
  })
);

export const ExtendBusinessValiditySchema = z.object({
  additionalDays: z.coerce.number().int().min(1).max(3650),
  remarks: z.string().trim().min(1, "Remarks are required").max(4000),
});

export const AdminLoginSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
  organizationCode: z
    .string()
    .trim()
    .min(1, "Organization code is required")
    .transform((s) => s.toUpperCase()),
});

export const UploadInvoiceTemplateSchema = z.object({
  templateId: z.coerce.number().int().positive().optional(),
  name: z.string().trim().min(1).max(200),
  scope: z.enum(["PLATFORM", "ORG"]).default("PLATFORM"),
  ownerBusinessId: z.coerce.number().int().positive().optional(),
});

export const PublishInvoiceTemplateSchema = z.object({
  versionId: z.coerce.number().int().positive().optional(),
});

export const ReoptimizeInvoiceTemplateSchema = z.object({
  versionId: z.coerce.number().int().positive().optional(),
});

export const AssignInvoiceTemplateSchema = z.object({
  templateVersionId: z.coerce.number().int().positive(),
  businessId: z.coerce.number().int().positive().optional(),
  setAsPlatformDefault: z.coerce.boolean().optional().default(false),
});

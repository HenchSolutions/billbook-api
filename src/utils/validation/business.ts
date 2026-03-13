import { z } from "zod";
import { BUSINESS_TAX_TYPES } from "../../constants/index.js";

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

import { z } from "zod";
import { limitQuery, offsetQuery } from "./common.js";

export const ListAdminBusinessesQuerySchema = z.object({
  limit: limitQuery(50, 500),
  offset: offsetQuery,
});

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

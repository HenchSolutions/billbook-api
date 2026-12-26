import { z } from "zod";
import { PaginationSchema } from "./common.js";

export const AuditQuerySchema = PaginationSchema.extend({
  action: z.string().min(1).max(50).optional(),
  /** One or more record types, comma-separated. */
  resourceType: z
    .string()
    .regex(/^[A-Z_]+(,[A-Z_]+)*$/, "Invalid resourceType")
    .transform((v) => v.split(","))
    .optional(),
  userId: z.coerce.number().int().positive().max(2147483647).optional(),
  startDate: z.iso.date("startDate must be YYYY-MM-DD").optional(),
  endDate: z.iso.date("endDate must be YYYY-MM-DD").optional(),
});

export type AuditFilters = Omit<z.infer<typeof AuditQuerySchema>, "page" | "pageSize">;

export const AuditActionSchema = AuditQuerySchema.required({ action: true });

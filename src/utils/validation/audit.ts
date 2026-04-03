import { z } from "zod";

export const AuditActionSchema = z.object({
  action: z.string().min(1, "Action parameter is required"),
  page: z.string().regex(/^\d+$/).transform(Number).default("1"),
  pageSize: z.string().regex(/^\d+$/).transform(Number).default("20"),
});

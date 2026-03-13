import { z } from "zod";

export const AuditActionSchema = z.object({
  action: z.string().min(1, "Action parameter is required"),
});

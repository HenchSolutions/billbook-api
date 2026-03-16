import { z } from "zod";
import { PARTY_TYPES, REPORT_FORMATS } from "../../constants/index.js";
import { DateRangeSchema, limitQuery, offsetQuery, positiveMoneyString } from "./common.js";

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
  contactPersonName: z.string().optional().nullable(),
  contactPersonMobile: z.string().optional().nullable(),
});

export const ListPartiesQuerySchema = z.object({
  type: z
    .string()
    .optional()
    .transform((s) =>
      s && PARTY_TYPES.includes(s as (typeof PARTY_TYPES)[number]) ? s : undefined
    ),
  includeInactive: z
    .string()
    .optional()
    .default("")
    .transform((s) => s === "true" || s === "1"),
  search: z.string().optional(),
  limit: limitQuery(100, 200),
  offset: offsetQuery,
});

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

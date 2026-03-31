import { z } from "zod";
import { PARTY_TYPES, REPORT_FORMATS } from "../../constants/index.js";
import { DateRangeSchema, limitQuery, moneyString, offsetQuery } from "./common.js";

/** Delivery / consignee location (alternate address + contact) for a party; many per party. */
export const PartyConsigneeSchema = z.object({
  label: z.string().max(100).optional().nullable(),
  consigneeName: z.string().trim().min(1, "Consignee name is required"),
  phone: z.string().max(20).optional().nullable(),
  email: z.string().email().optional().nullable(),
  address: z.string().trim().min(1, "Delivery address is required"),
  city: z.string().max(100).optional().nullable(),
  state: z.string().max(100).optional().nullable(),
  postalCode: z.string().max(10).optional().nullable(),
  isDefault: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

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
  openingBalance: moneyString("openingBalance").default("0"),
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

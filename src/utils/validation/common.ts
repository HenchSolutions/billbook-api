import { z } from "zod";

// Zod's own text for a missing field ("expected string, received undefined") is not for end users.
z.config({ customError: (issue) => (issue.input === undefined ? "Required" : undefined) });

/** Missing values keep the default "required" message. */
const mustBeString = (fieldName: string) => (issue: { input?: unknown }) =>
  issue.input === undefined ? undefined : `${fieldName} must be a string, not a number`;

export const moneyString = (fieldName: string) =>
  z
    .string({ error: mustBeString(fieldName) })
    .regex(
      /^-?\d+(\.\d{1,2})?$/,
      `${fieldName} must be a decimal string with up to 2 decimal places (e.g. "100.50")`
    );

export const positiveMoneyString = (fieldName: string) =>
  z
    .string({ error: mustBeString(fieldName) })
    .regex(
      /^\d+(\.\d{1,2})?$/,
      `${fieldName} must be a non-negative decimal string with up to 2 decimal places (e.g. "100.50")`
    );

export const rateString = (fieldName: string) =>
  z
    .string({ error: mustBeString(fieldName) })
    .regex(/^\d+(\.\d{1,2})?$/, `${fieldName} must be a non-negative decimal string (e.g. "18.00")`)
    .refine((v) => parseFloat(v) <= 100, { message: `${fieldName} must be ≤ 100` });

export const MAX_STOCK_ADJUSTMENT_QUANTITY = 10_000;
export const MAX_REPORT_DATE_RANGE_MONTHS = 12;

export const limitQuery = (defaultLimit: number = 100, maxLimit: number = 200) =>
  z
    .string()
    .optional()
    .default(String(defaultLimit))
    .transform((s) => {
      const n = parseInt(s, 10);
      return Math.min(Math.max(1, Number.isFinite(n) ? n : defaultLimit), maxLimit);
    });

export const offsetQuery = z
  .string()
  .optional()
  .default("0")
  .transform((s) => {
    const n = parseInt(s, 10);
    return Math.max(0, Number.isFinite(n) ? n : 0);
  });

export const optionalNumericQuery = z
  .string()
  .optional()
  .transform((s) => {
    if (s == null || s === "") return undefined;
    const n = parseInt(s, 10);
    return Number.isFinite(n) ? n : undefined;
  });

export const PaginationSchema = z.object({
  page: z.string().regex(/^\d+$/).transform(Number).prefault("1"),
  pageSize: z.string().regex(/^\d+$/).transform(Number).prefault("20"),
});

export const DateRangeSchema = z
  .object({
    startDate: z.iso.date("startDate must be YYYY-MM-DD"),
    endDate: z.iso.date("endDate must be YYYY-MM-DD"),
  })
  .refine(
    (data) => {
      const start = new Date(data.startDate);
      const end = new Date(data.endDate);
      const diffMs = end.getTime() - start.getTime();
      const diffMonths = diffMs / (1000 * 60 * 60 * 24 * 30.44);
      return diffMonths <= MAX_REPORT_DATE_RANGE_MONTHS;
    },
    {
      message: `Date range must not exceed ${MAX_REPORT_DATE_RANGE_MONTHS} months`,
      path: ["endDate"],
    }
  )
  .refine((data) => new Date(data.startDate) <= new Date(data.endDate), {
    message: "startDate must be before or equal to endDate",
    path: ["startDate"],
  });

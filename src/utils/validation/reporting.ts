import { z } from "zod";
import { INVOICE_TYPES } from "../../constants/enums.js";
import { MAX_REPORT_DATE_RANGE_MONTHS, limitQuery } from "./common.js";

const reportFormatSchema = z.enum(["json", "csv"]).optional().default("json");

/** Date range + optional row cap for register exports (default 2000, max 5000). */
export const ReportRegisterQuerySchema = z
  .object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD"),
    limit: limitQuery(2000, 5000),
    format: reportFormatSchema,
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

/** Invoice register supports optional invoiceType pre-filter (applied server-side before limit). */
export const InvoiceRegisterQuerySchema = z
  .object({
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD"),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD"),
    limit: limitQuery(2000, 5000),
    format: reportFormatSchema,
    invoiceType: z.enum(INVOICE_TYPES).optional(),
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

/** Optional row cap for debt / payables / aging registers (point-in-time or capped lists). */
export const DebtRegisterQuerySchema = z.object({
  limit: limitQuery(2000, 5000),
  format: reportFormatSchema,
});

/** Receivables aging: open FINAL sale invoices with balance due; optional `asOf` calendar day for buckets. */
export const ReceivablesAgingQuerySchema = z.object({
  limit: limitQuery(2000, 5000),
  format: reportFormatSchema,
  asOf: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "asOf must be YYYY-MM-DD")
    .optional(),
});

/**
 * Dashboard KPIs. Supports two modes:
 *  - filter=monthly : auto-computes current calendar month; startDate/endDate ignored.
 *  - filter=overall : all-time totals; no date filter applied to period metrics.
 *  - No filter      : explicit startDate + endDate required (same 12-month max range as before).
 */
export const DashboardQuerySchema = z
  .object({
    filter: z.enum(["monthly", "overall"]).optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "startDate must be YYYY-MM-DD")
      .optional(),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "endDate must be YYYY-MM-DD")
      .optional(),
  })
  .refine(
    (data) => {
      if (data.filter) return true;
      return !!data.startDate && !!data.endDate;
    },
    {
      message: "startDate and endDate are required when filter is not provided",
      path: ["startDate"],
    }
  )
  .refine(
    (data) => {
      if (data.filter || !data.startDate || !data.endDate) return true;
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
  .refine(
    (data) => {
      if (data.filter || !data.startDate || !data.endDate) return true;
      return new Date(data.startDate) <= new Date(data.endDate);
    },
    { message: "startDate must be before or equal to endDate", path: ["startDate"] }
  );

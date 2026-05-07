import { MAX_REPORT_DATE_RANGE_MONTHS } from "../../utils/validation/common.js";
import { successEnvelope } from "../success-envelope.js";

const formatParam = {
  name: "format",
  in: "query" as const,
  required: false,
  schema: { type: "string" as const, enum: ["json", "csv"] as const, default: "json" },
  description: "json (default) or csv file download.",
} as const;

const dateRangeParams = [
  {
    name: "startDate",
    in: "query" as const,
    required: true,
    schema: { type: "string" as const, format: "date", example: "2026-01-01" },
  },
  {
    name: "endDate",
    in: "query" as const,
    required: true,
    schema: { type: "string" as const, format: "date", example: "2026-01-31" },
  },
  {
    name: "limit",
    in: "query" as const,
    required: false,
    schema: { type: "integer" as const, default: 2000, minimum: 1, maximum: 5000 },
    description: "Max rows returned (default 2000).",
  },
  formatParam,
] as const;

const invoiceTypeParam = {
  name: "invoiceType",
  in: "query" as const,
  required: false,
  schema: {
    type: "string" as const,
    enum: ["SALE_INVOICE", "SALE_RETURN", "PURCHASE_INVOICE", "PURCHASE_RETURN"] as const,
  },
  description:
    "Optional invoice type filter. Applied server-side before limit (and for CSV exports).",
} as const;

export const swaggerPathsReports = {
  "/api/reports/receipt-register": {
    get: {
      summary: "Receipt register",
      description: `Lists receipts in \`received_at\` range for the business. Max ${MAX_REPORT_DATE_RANGE_MONTHS}-month range.`,
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [...dateRangeParams],
      responses: {
        "200": {
          description: "Receipt register rows (JSON) or CSV when format=csv",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/ReceiptRegisterReport"),
            },
            "text/csv": { schema: { type: "string" as const, format: "binary" as const } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
      },
    },
  },
  "/api/reports/invoice-register": {
    get: {
      summary: "Invoice register",
      description: `Lists **FINAL** non-deleted invoices in \`invoice_date\` range (draft/cancelled excluded — same basis as dashboard sales/purchase). Max ${MAX_REPORT_DATE_RANGE_MONTHS}-month range.`,
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [...dateRangeParams, invoiceTypeParam],
      responses: {
        "200": {
          description: "Invoice register rows (JSON) or CSV when format=csv",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/InvoiceRegisterReport"),
            },
            "text/csv": { schema: { type: "string" as const, format: "binary" as const } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
      },
    },
  },
  "/api/reports/debt-register": {
    get: {
      summary: "Debt register (receivables)",
      description:
        "Parties who owe the business money (positive ledger balance), sorted by outstanding descending. Point-in-time snapshot.",
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "limit",
          in: "query" as const,
          required: false,
          schema: { type: "integer" as const, default: 2000, minimum: 1, maximum: 5000 },
        },
        formatParam,
      ],
      responses: {
        "200": {
          description: "Debt register (JSON) or CSV when format=csv",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/DebtRegisterReport"),
            },
            "text/csv": { schema: { type: "string" as const, format: "binary" as const } },
          },
        },
      },
    },
  },
  "/api/reports/payables-register": {
    get: {
      summary: "Payables register",
      description:
        "Parties the business owes (negative ledger balance), sorted by payable amount descending. Point-in-time snapshot.",
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "limit",
          in: "query" as const,
          required: false,
          schema: { type: "integer" as const, default: 2000, minimum: 1, maximum: 5000 },
        },
        formatParam,
      ],
      responses: {
        "200": {
          description: "Payables register (JSON) or CSV when format=csv",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PayablesRegisterReport"),
            },
            "text/csv": { schema: { type: "string" as const, format: "binary" as const } },
          },
        },
      },
    },
  },
  "/api/reports/receivables-aging": {
    get: {
      summary: "Receivables aging",
      description:
        "Open FINAL sale-side invoices with balance due, bucketed by days past due date (or invoice date if no due date). Optional asOf (YYYY-MM-DD) for the anchor day.",
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "limit",
          in: "query" as const,
          required: false,
          schema: { type: "integer" as const, default: 2000, minimum: 1, maximum: 5000 },
        },
        {
          name: "asOf",
          in: "query" as const,
          required: false,
          schema: { type: "string" as const, format: "date", example: "2026-03-31" },
          description: "Calendar day for aging buckets (defaults to today).",
        },
        formatParam,
      ],
      responses: {
        "200": {
          description: "Aging lines and bucket totals (JSON) or CSV when format=csv",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/ReceivablesAgingReport"),
            },
            "text/csv": { schema: { type: "string" as const, format: "binary" as const } },
          },
        },
      },
    },
  },
  "/api/reports/credit-note-register": {
    get: {
      summary: "Credit note register",
      description: `Non-deleted credit notes in \`created_at\` range. Max ${MAX_REPORT_DATE_RANGE_MONTHS}-month range.`,
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [...dateRangeParams],
      responses: {
        "200": {
          description: "Credit notes (JSON) or CSV when format=csv",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CreditNoteRegisterReport"),
            },
            "text/csv": { schema: { type: "string" as const, format: "binary" as const } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
      },
    },
  },
  "/api/reports/payout-register": {
    get: {
      summary: "Payout register",
      description: `Outbound payments/expenses (\`payments.payment_category\` set) in \`created_at\` range. Max ${MAX_REPORT_DATE_RANGE_MONTHS}-month range.`,
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [...dateRangeParams],
      responses: {
        "200": {
          description: "Payout rows (JSON) or CSV when format=csv",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PayoutRegisterReport"),
            },
            "text/csv": { schema: { type: "string" as const, format: "binary" as const } },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
      },
    },
  },
  "/api/reports/dashboard": {
    get: {
      summary: "Dashboard",
      description: `Period totals from receipts, invoices, payouts; plus point-in-time receivables and payables from party ledger.\n\n**Filter modes** (mutually exclusive with startDate/endDate):\n- \`filter=monthly\` — current calendar month (dates auto-computed, no startDate/endDate needed)\n- \`filter=overall\` — all-time totals (no date filter applied to period metrics)\n- No filter — explicit \`startDate\` + \`endDate\` required (max ${MAX_REPORT_DATE_RANGE_MONTHS}-month range)`,
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "filter",
          in: "query" as const,
          required: false,
          schema: { type: "string" as const, enum: ["monthly", "overall"] as const },
          description:
            "Shorthand filter mode. When set, startDate/endDate are ignored. `monthly` = current calendar month; `overall` = all-time.",
        },
        {
          name: "startDate",
          in: "query" as const,
          required: false,
          schema: { type: "string" as const, format: "date", example: "2026-01-01" },
          description: "Required when filter is not provided.",
        },
        {
          name: "endDate",
          in: "query" as const,
          required: false,
          schema: { type: "string" as const, format: "date", example: "2026-01-31" },
          description: "Required when filter is not provided.",
        },
      ],
      responses: {
        "200": {
          description:
            "Standard success envelope; `data` is ReportsDashboard (monetary fields as decimal strings). `period.startDate` and `period.endDate` are null when filter=overall.",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/ReportsDashboard"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
      },
    },
  },
} as const;

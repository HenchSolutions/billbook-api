export const swaggerPathsTax = {
  "/api/tax/gst-summary": {
    get: {
      summary: "Get GST summary for a date range",
      description:
        "Maximum 12-month date range. Start date must not be after end date. Returns 400 if constraints are violated.",
      tags: ["Tax"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "GST summary report",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/GSTSummaryReport" } },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
  "/api/tax/itemized-report": {
    get: {
      summary: "Get itemized GST report",
      description:
        "Maximum 12-month date range. Start date must not be after end date. Returns 400 if constraints are violated.",
      tags: ["Tax"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "Itemized GST report",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/ItemizedTaxReport" } },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
  "/api/tax/gst/export": {
    get: {
      summary: "Export GST data for filing",
      description:
        "Returns GST summary + itemized invoice breakdown in export-ready JSON. Scoped by business. Maximum 12-month date range.",
      tags: ["Tax"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "startDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          required: true,
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "GST export data with full summary and invoice breakdown",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  format: { type: "string" as const, example: "json" },
                  exportedAt: { type: "string" as const, format: "date-time" },
                  period: {
                    type: "object" as const,
                    properties: {
                      startDate: { type: "string" as const, format: "date" },
                      endDate: { type: "string" as const, format: "date" },
                    },
                  },
                  summary: { $ref: "#/components/schemas/GSTSummaryReport" },
                  invoices: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/ItemizedTaxItem" },
                  },
                  invoiceCount: { type: "integer" as const },
                },
              },
            },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
} as const;

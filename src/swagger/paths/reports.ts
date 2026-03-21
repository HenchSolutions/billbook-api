export const swaggerPathsReports = {
  "/api/reports/sales": {
    get: {
      summary: "Get sales report for a date range",
      description:
        "Maximum 12-month date range. Start date must not be after end date. Returns 400 if constraints are violated.",
      tags: ["Reports"],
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
          description: "Sales report",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/SalesReport" } },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
  "/api/reports/sales/export": {
    get: {
      summary: "Export sales data",
      description:
        "Returns sales data with metadata in export-ready JSON format. Scoped by business. Maximum 12-month date range.",
      tags: ["Reports"],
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
          description: "Sales export data with metadata",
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
                  recordCount: { type: "integer" as const },
                  data: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/SalesReportItem" },
                  },
                  summary: {
                    type: "object" as const,
                    properties: {
                      totalInvoices: { type: "integer" as const },
                      totalAmount: { type: "string" as const },
                      totalTax: { type: "string" as const },
                      totalPaid: { type: "string" as const },
                      totalOutstanding: { type: "string" as const },
                    },
                  },
                },
              },
            },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
  "/api/reports/party-outstanding": {
    get: {
      summary: "Get outstanding balances per party",
      tags: ["Reports"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Party outstanding balances",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/PartyOutstandingReport" },
            },
          },
        },
      },
    },
  },
  "/api/reports/item-sales": {
    get: {
      summary: "Get item-wise sales report",
      description:
        "Maximum 12-month date range. Start date must not be after end date. Returns 400 if constraints are violated.",
      tags: ["Reports"],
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
          description: "Item sales report",
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ItemSalesReport" },
            },
          },
        },
        "400": { description: "Date range exceeds 12 months or start > end" },
      },
    },
  },
} as const;

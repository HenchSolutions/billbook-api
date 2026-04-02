import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsBusiness = {
  "/api/business/profile": {
    get: {
      summary: "Get business profile",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Business profile",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessProfile"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    put: {
      summary: "Update business profile",
      description: "Requires OWNER role",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateBusinessProfile" } },
        },
      },
      responses: {
        "200": {
          description: "Profile updated",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessProfile"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/business/settings": {
    get: {
      summary: "Get business document settings (effective values)",
      description:
        "Invoice/receipt/outbound prefixes & sequence baselines, optional default due days, FY month for numbering. Any authenticated business member.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Effective settings (merged with defaults / business profile)",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessSettings"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
    put: {
      summary: "Update business document settings (partial)",
      description:
        "OWNER only. Send at least one field. Use `null` to clear an override (prefix → default INV/REC/PAY; sequence → 1; defaultDueDays → off; financialYearStartMonth → use business profile).",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/UpdateBusinessSettings" } },
        },
      },
      responses: {
        "200": {
          description: "Updated effective settings",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessSettings"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/business/users": {
    get: {
      summary: "List business users",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "List of business users",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/BusinessUsersListData"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/business/dashboard": {
    get: {
      summary: "Get business dashboard metrics",
      description:
        "Sales-focused dashboard: revenue, receivables, and invoice widgets use SALE_INVOICE / SALE_RETURN only. Purchase bills are not included in those sections.",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description:
            "Standard success envelope; `data` matches DashboardMetrics (numbers are JSON numbers, dates ISO 8601).",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/DashboardMetrics"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
} as const;

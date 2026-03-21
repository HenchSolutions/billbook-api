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
            "application/json": { schema: { $ref: "#/components/schemas/BusinessProfile" } },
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
        "200": { description: "Profile updated" },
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
            "application/json": { schema: { $ref: "#/components/schemas/BusinessSettings" } },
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
            "application/json": { schema: { $ref: "#/components/schemas/BusinessSettings" } },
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
        "200": { description: "List of business users" },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/business/dashboard": {
    get: {
      summary: "Get business dashboard metrics",
      tags: ["Business"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description:
            "Dashboard metrics with revenue trends, top items, customers, and recent activity",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  success: { type: "boolean", example: true },
                  data: { $ref: "#/components/schemas/DashboardMetrics" },
                  message: { type: "string", example: "Dashboard data retrieved successfully" },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
} as const;

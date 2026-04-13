import { MAX_REPORT_DATE_RANGE_MONTHS } from "../../utils/validation/common.js";
import { successEnvelope, successEnvelopeData } from "../success-envelope.js";

export const swaggerPathsAdmin = {
  "/api/admin/businesses": {
    get: {
      summary: "List registered businesses (admin)",
      description:
        "Paginated list of customer businesses (excludes the reserved admin org). Requires JWT with role **ADMIN**.",
      tags: ["Admin"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "limit",
          in: "query" as const,
          schema: { type: "integer" as const, default: 50, minimum: 1, maximum: 500 },
        },
        {
          name: "offset",
          in: "query" as const,
          schema: { type: "integer" as const, default: 0, minimum: 0 },
        },
      ],
      responses: {
        "200": {
          description: "List with total count",
          content: {
            "application/json": {
              schema: successEnvelopeData({
                type: "object" as const,
                properties: {
                  items: { type: "array" as const, items: { type: "object" as const } },
                  total: { type: "integer" as const },
                  limit: { type: "integer" as const },
                  offset: { type: "integer" as const },
                },
              }),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/admin/transactions": {
    get: {
      summary: "Platform transaction register (admin)",
      description: `Cross-tenant \`business_transactions\` for all **customer** businesses (excludes the reserved admin org). Optional **businessId** filters to one tenant. Paginated with **offset**. Same max **${MAX_REPORT_DATE_RANGE_MONTHS}**-month window as reports. Requires JWT with role **ADMIN** (admin organization).`,
      tags: ["Admin"],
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
        {
          name: "limit",
          in: "query" as const,
          required: false,
          schema: { type: "integer" as const, default: 2000, minimum: 1, maximum: 5000 },
        },
        {
          name: "offset",
          in: "query" as const,
          required: false,
          schema: { type: "integer" as const, default: 0, minimum: 0 },
        },
        {
          name: "businessId",
          in: "query" as const,
          required: false,
          schema: { type: "integer" as const, minimum: 1 },
          description: "Optional: restrict to a single business id.",
        },
      ],
      responses: {
        "200": {
          description: "Paginated transactions with total count",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/AdminPlatformTransactionsReport"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/admin/businesses/{businessId}/validity": {
    patch: {
      summary: "Extend business trial validity (admin)",
      description:
        "Adds calendar days to the business validity end from **max(now, current validity end)**. **remarks** is mandatory for audit.",
      tags: ["Admin"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "businessId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object" as const,
              required: ["additionalDays", "remarks"],
              properties: {
                additionalDays: { type: "integer" as const, minimum: 1, maximum: 3650 },
                remarks: { type: "string" as const, minLength: 1 },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Validity updated",
          content: {
            "application/json": {
              schema: successEnvelopeData({
                type: "object" as const,
                properties: {
                  businessId: { type: "integer" as const },
                  previousValidityEnd: { type: "string" as const, nullable: true },
                  newValidityEnd: { type: "string" as const },
                },
              }),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { description: "Business not found" },
      },
    },
  },
} as const;

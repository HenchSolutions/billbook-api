import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsAudit = {
  "/api/audit": {
    get: {
      summary: "List audit logs (paginated)",
      description: "Requires OWNER role",
      tags: ["Audit"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "page", in: "query" as const, schema: { type: "integer" as const, default: 1 } },
        {
          name: "pageSize",
          in: "query" as const,
          schema: { type: "integer" as const, default: 20 },
        },
        { name: "action", in: "query" as const, schema: { type: "string" as const } },
        {
          name: "resourceType",
          in: "query" as const,
          description: "One or more record types, comma-separated",
          schema: { type: "string" as const, example: "STOCK_ENTRY,STOCK_ADJUSTMENT" },
        },
        { name: "userId", in: "query" as const, schema: { type: "integer" as const } },
        {
          name: "startDate",
          in: "query" as const,
          description: "First day, Indian time",
          schema: { type: "string" as const, format: "date" },
        },
        {
          name: "endDate",
          in: "query" as const,
          description: "Last day, Indian time",
          schema: { type: "string" as const, format: "date" },
        },
      ],
      responses: {
        "200": {
          description: "Paginated audit logs",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/AuditLogListData"),
            },
          },
        },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/audit/users": {
    get: {
      summary: "List people who appear in the audit log",
      tags: ["Audit"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": { description: "`data.users`: `{ id, name }[]`" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/audit/by-action": {
    get: {
      summary: "Filter audit logs by action type",
      description: "Requires OWNER role",
      tags: ["Audit"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "action",
          in: "query" as const,
          required: true,
          schema: {
            type: "string" as const,
            enum: ["CREATE", "UPDATE", "DELETE", "FINALIZE", "CANCEL"],
          },
        },
      ],
      responses: {
        "200": {
          description: "Filtered audit logs",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/AuditLogListData"),
            },
          },
        },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
  "/api/audit/{resourceType}/{resourceId}": {
    get: {
      summary: "Get audit logs for a specific resource",
      description: "Requires OWNER role",
      tags: ["Audit"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "resourceType",
          in: "path" as const,
          required: true,
          schema: { type: "string" as const },
        },
        {
          name: "resourceId",
          in: "path" as const,
          required: true,
          schema: { type: "integer" as const },
        },
      ],
      responses: {
        "200": {
          description: "Resource audit logs",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/AuditLogListData"),
            },
          },
        },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
} as const;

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
      ],
      responses: {
        "200": {
          description: "Paginated audit logs",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  logs: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/AuditLog" },
                  },
                  page: { type: "integer" as const, description: "Current page (1-indexed)" },
                  pageSize: { type: "integer" as const, description: "Items per page" },
                  count: {
                    type: "integer" as const,
                    description: "Total number of matching audit logs",
                  },
                },
              },
            },
          },
        },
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
        "200": { description: "Filtered audit logs" },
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
        "200": { description: "Resource audit logs" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
} as const;

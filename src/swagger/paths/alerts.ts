export const swaggerPathsAlerts = {
  "/api/alerts": {
    get: {
      summary: "List alerts for the business",
      description:
        "Returns alerts (e.g. LOW_STOCK when item quantity drops below minStockThreshold). Optional ?unreadOnly=true to filter unread only.",
      tags: ["Alerts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        {
          name: "unreadOnly",
          in: "query" as const,
          schema: { type: "boolean" as const },
          description: "If true, return only unread alerts",
        },
      ],
      responses: {
        "200": {
          description: "List of alerts",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  alerts: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/Alert" },
                  },
                  count: { type: "integer" as const },
                },
              },
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/alerts/{alertId}/read": {
    patch: {
      summary: "Mark alert as read",
      tags: ["Alerts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "alertId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      responses: {
        "200": { description: "Alert marked as read" },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
} as const;

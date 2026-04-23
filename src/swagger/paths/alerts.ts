import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsAlerts = {
  "/api/alerts": {
    get: {
      summary: "List alerts for the business",
      description:
        "Requires `alerts.view`. Returns alerts (e.g. LOW_STOCK when quantity drops below minimum stock / minStockThreshold). Optional ?unreadOnly=true to filter unread only.",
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
              schema: successEnvelope("#/components/schemas/AlertsListData"),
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
      description: "Requires `alerts.manage`.",
      tags: ["Alerts"],
      security: [{ BearerAuth: [] }],
      parameters: [
        { name: "alertId", in: "path" as const, required: true, schema: { type: "integer" } },
      ],
      responses: {
        "200": {
          description: "Alert marked as read",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/Alert"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
} as const;

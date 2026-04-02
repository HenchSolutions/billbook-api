import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsSubscriptions = {
  "/api/subscriptions/plans": {
    get: {
      summary: "List available subscription plans",
      tags: ["Subscriptions"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Available plans",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/SubscriptionPlansListData"),
            },
          },
        },
      },
    },
  },
  "/api/subscriptions/current": {
    get: {
      summary: "Get current business subscription",
      tags: ["Subscriptions"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Current subscription with plan details",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/SubscriptionWithPlanData"),
            },
          },
        },
        "404": { $ref: "#/components/responses/NotFound" },
      },
    },
  },
  "/api/subscriptions": {
    post: {
      summary: "Subscribe to a plan",
      description: "Requires OWNER role",
      tags: ["Subscriptions"],
      security: [{ BearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/CreateSubscription" } },
        },
      },
      responses: {
        "201": {
          description: "Subscription created",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/Subscription"),
            },
          },
        },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { description: "Plan not found" },
      },
    },
  },
} as const;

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
              schema: {
                type: "object" as const,
                properties: {
                  plans: {
                    type: "array" as const,
                    items: { $ref: "#/components/schemas/SubscriptionPlan" },
                  },
                },
              },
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
      responses: { "200": { description: "Current subscription" } },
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
        "201": { description: "Subscription created" },
        "403": { $ref: "#/components/responses/Forbidden" },
        "404": { description: "Plan not found" },
      },
    },
  },
} as const;

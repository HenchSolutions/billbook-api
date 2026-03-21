export const swaggerPathsHealth = {
  "/api/health": {
    get: {
      summary: "Health check",
      tags: ["Health"],
      responses: {
        "200": {
          description: "Service is healthy",
          content: {
            "application/json": {
              schema: {
                type: "object" as const,
                properties: {
                  status: { type: "string" as const, example: "ok" },
                  timestamp: { type: "string" as const, format: "date-time" },
                },
              },
            },
          },
        },
      },
    },
  },
} as const;

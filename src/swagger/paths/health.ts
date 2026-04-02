import { successEnvelope } from "../success-envelope.js";

export const swaggerPathsHealth = {
  "/api/health": {
    get: {
      summary: "Health check",
      description: "Unauthenticated. Returns standard `{ success, data }` envelope.",
      tags: ["Health"],
      responses: {
        "200": {
          description: "Service is healthy",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/HealthCheckData"),
            },
          },
        },
      },
    },
  },
} as const;

import cors from "cors";
import express, { Express } from "express";
import { config } from "./config.js";
import { RATE_LIMIT, UPLOAD } from "./constants/index.js";
import { errorHandler } from "./middleware/error.js";
import { rateLimit } from "./middleware/rateLimit.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import apiRoutes from "./routers.js";
import swaggerDocument from "./swagger/index.js";
import { getClientIp, runWithRequestContext } from "./utils/request-context.js";

export const createApp = (): Express => {
  const app: Express = express();

  // CORS — restrict origins in production
  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
    : [];
  const corsOptions: cors.CorsOptions = {
    origin: config.isDev ? (allowedOrigins.length ? allowedOrigins : true) : allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key", "X-Request-Id"],
    exposedHeaders: ["X-Request-Id"],
    credentials: true,
  };
  app.use(cors(corsOptions));

  // Body parsing middleware
  app.use(express.json({ limit: UPLOAD.MAX_SIZE }));
  app.use(express.urlencoded({ limit: UPLOAD.MAX_SIZE, extended: true }));

  // Rate limiting (higher limits in development to avoid hitting 429 during local testing)
  const maxRequests = config.isDev ? 2000 : RATE_LIMIT.MAX_REQUESTS;
  app.use(rateLimit(RATE_LIMIT.WINDOW_MS, maxRequests));
  app.use(requestIdMiddleware);

  // Swagger API docs - serve spec as JSON
  app.get("/api/docs/swagger.json", (_req, res) => {
    res.json(swaggerDocument);
  });

  // Swagger UI - custom HTML using CDN assets (works in serverless)
  app.get("/api/docs", (_req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.send(`
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>BillBook API Documentation</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui.min.css" />
  <style>.swagger-ui .topbar { display: none }</style>
</head>
<body>
  <div id="swagger-ui"></div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui-bundle.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/swagger-ui/5.11.0/swagger-ui-standalone-preset.min.js"></script>
  <script>
    window.onload = () => {
      SwaggerUIBundle({
        url: '/api/docs/swagger.json',
        dom_id: '#swagger-ui',
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: 'StandaloneLayout'
      });
    };
  </script>
</body>
</html>
    `);
  });

  // Request context for audit IP and user-agent (must run before API routes that log audit)
  app.use("/api", (req, _res, next) => {
    runWithRequestContext(
      { ip: getClientIp(req), userAgent: req.get("user-agent") ?? undefined },
      () => next()
    );
  });

  // Root health endpoint
  app.get("/", (_req, res) => {
    res.json({
      name: "BillBook API",
      version: "1.0.0",
      status: "ok",
      docs: "/api/docs",
      timestamp: new Date().toISOString(),
    });
  });

  // API routes
  app.use("/api", apiRoutes);

  // Global error handler (must be last)
  app.use(errorHandler);

  return app;
};

// Default export for Vercel serverless
export default createApp();

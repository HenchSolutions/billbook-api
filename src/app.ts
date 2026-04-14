import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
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

const __dirname = dirname(fileURLToPath(import.meta.url));
const swaggerUiHtml = readFileSync(join(__dirname, "static/swagger-ui.html"), "utf8");

export const createApp = (): Express => {
  const app: Express = express();

  // `trust proxy` so `req.ip` is the client (not the LB) for rate limits and audit logs.
  app.set("trust proxy", 1);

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

  app.use(express.json({ limit: UPLOAD.MAX_SIZE }));
  app.use(express.urlencoded({ limit: UPLOAD.MAX_SIZE, extended: true }));

  app.use(requestIdMiddleware);

  const maxRequests = config.isDev ? 2000 : RATE_LIMIT.MAX_REQUESTS;
  app.use(rateLimit(RATE_LIMIT.WINDOW_MS, maxRequests));

  app.get("/api/docs/swagger.json", (_req, res) => {
    res.json(swaggerDocument);
  });

  app.get("/api/docs", (_req, res) => {
    res.setHeader("Content-Type", "text/html");
    res.send(swaggerUiHtml);
  });

  app.use("/api", (req, _res, next) => {
    runWithRequestContext(
      { ip: getClientIp(req), userAgent: req.get("user-agent") ?? undefined },
      () => next()
    );
  });

  app.get("/", (_req, res) => {
    res.json({
      name: "BillBook API",
      version: "1.0.0",
      status: "ok",
      docs: "/api/docs",
      timestamp: new Date().toISOString(),
    });
  });

  app.use("/api", apiRoutes);

  app.use(errorHandler);

  return app;
};

export default createApp();

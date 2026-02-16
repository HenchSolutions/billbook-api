import cors from "cors";
import express, { Express, RequestHandler } from "express";
import * as helmetModule from "helmet";
import swaggerUi from "swagger-ui-express";
import { config } from "./config.js";
import { RATE_LIMIT, UPLOAD } from "./constants/index.js";
import { errorHandler } from "./middleware/error.js";
import { rateLimit } from "./middleware/rateLimit.js";
import apiRoutes from "./routers.js";
import swaggerDocument from "./swagger.js";

// Workaround for helmet ESM/CJS interop with NodeNext module resolution
const helmet = (helmetModule as unknown as { default: typeof helmetModule.default }).default;

export const createApp = (): Express => {
  const app: Express = express();

  // Security headers
  app.use(helmet() as RequestHandler);

  // CORS — restrict origins in production
  const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
    : [];
  const corsOptions: cors.CorsOptions = {
    origin: config.isDev ? (allowedOrigins.length ? allowedOrigins : true) : allowedOrigins,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
    credentials: true,
  };
  app.use(cors(corsOptions));

  // Body parsing middleware
  app.use(express.json({ limit: UPLOAD.MAX_SIZE }));
  app.use(express.urlencoded({ limit: UPLOAD.MAX_SIZE, extended: true }));

  // Rate limiting
  app.use(rateLimit(RATE_LIMIT.WINDOW_MS, RATE_LIMIT.MAX_REQUESTS));

  // Swagger API docs
  app.use(
    "/api/docs",
    swaggerUi.serve,
    swaggerUi.setup(swaggerDocument, {
      customCss: ".swagger-ui .topbar { display: none }",
      customSiteTitle: "BillBook API Documentation",
    })
  );

  // API routes
  app.use("/api", apiRoutes);

  // Global error handler (must be last)
  app.use(errorHandler);

  return app;
};

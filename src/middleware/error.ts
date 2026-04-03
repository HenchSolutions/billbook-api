import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { config } from "../config.js";
import { ApiError } from "../constants/index.js";
import { ApiResponseDto } from "../dtos/index.js";
import {
  findPgDriverError,
  isDrizzleQueryFailure,
  mapPgErrorToResponse,
} from "../utils/map-db-error.js";

function errBody(req: Request, body: Record<string, unknown>): ApiResponseDto<null> {
  return { ...body, requestId: req.requestId } as ApiResponseDto<null>;
}

function logServerError(req: Request, error: unknown, extra?: Record<string, unknown>) {
  const rid = req.requestId ?? "—";
  const method = req.method;
  const path = req.originalUrl ?? req.url;
  console.error(`[${rid}] [API ${method} ${path}]`, error);
  if (error instanceof Error && error.cause) {
    console.error("  cause:", error.cause);
  }
  if (extra && Object.keys(extra).length) {
    console.error("  context:", extra);
  }
}

export const errorHandler = (error: unknown, req: Request, res: Response, _next: NextFunction) => {
  // Zod validation errors
  if (error instanceof ZodError) {
    const formattedErrors = error.errors.map((err) => ({
      path: err.path.join("."),
      message: err.message,
    }));

    return res.status(400).json(
      errBody(req, {
        success: false,
        error: "Validation error",
        details: formattedErrors,
      })
    );
  }

  // Custom API errors
  if (error instanceof ApiError) {
    return res.status(error.statusCode).json(
      errBody(req, {
        success: false,
        error: error.message,
        details: error.details,
      })
    );
  }

  // PostgreSQL (via Drizzle): real error is usually on error.cause
  if (error instanceof Error) {
    const pg = findPgDriverError(error);
    if (pg) {
      const mapped = mapPgErrorToResponse(pg);
      logServerError(req, error, {
        pgCode: pg.code,
        constraint: pg.constraint,
        detail: pg.detail,
      });
      return res.status(mapped.status).json(
        errBody(req, {
          success: false,
          error: mapped.message,
          ...(mapped.code ? { details: { code: mapped.code } } : {}),
        })
      );
    }

    // Drizzle query error without readable pg cause — still log, hide SQL from client
    if (isDrizzleQueryFailure(error)) {
      logServerError(req, error);
      return res.status(500).json(
        errBody(req, {
          success: false,
          error: config.isDev
            ? "Database query failed. Check server logs for the full query and Postgres error."
            : "Could not save your data. Please try again.",
        })
      );
    }

    const statusCode = 500;
    const message = config.isDev ? error.message : "Internal server error";
    logServerError(req, error);

    return res.status(statusCode).json(errBody(req, { success: false, error: message }));
  }

  // Unknown errors (non-Error throw)
  const rid = req.requestId ?? "—";
  console.error(
    `[${rid}] [API ${req.method} ${req.originalUrl ?? req.url}] Non-Error thrown:`,
    error
  );
  return res.status(500).json(errBody(req, { success: false, error: "Internal server error" }));
};

// Wrapper for async route handlers
export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

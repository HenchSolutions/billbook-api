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

function logServerError(req: Request, error: unknown, extra?: Record<string, unknown>) {
  const method = req.method;
  const path = req.originalUrl ?? req.url;
  console.error(`[API ${method} ${path}]`, error);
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

    return res.status(400).json({
      success: false,
      error: "Validation error",
      details: formattedErrors,
    } as ApiResponseDto<null>);
  }

  // Custom API errors
  if (error instanceof ApiError) {
    return res.status(error.statusCode).json({
      success: false,
      error: error.message,
      details: error.details,
    } as ApiResponseDto<null>);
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
      const body: ApiResponseDto<null> = {
        success: false,
        error: mapped.message,
        ...(mapped.code ? { details: { code: mapped.code } } : {}),
      };
      return res.status(mapped.status).json(body);
    }

    // Drizzle query error without readable pg cause — still log, hide SQL from client
    if (isDrizzleQueryFailure(error)) {
      logServerError(req, error);
      return res.status(500).json({
        success: false,
        error: config.isDev
          ? "Database query failed. Check server logs for the full query and Postgres error."
          : "Could not save your data. Please try again.",
      } as ApiResponseDto<null>);
    }

    const statusCode = 500;
    const message = config.isDev ? error.message : "Internal server error";
    logServerError(req, error);

    return res.status(statusCode).json({
      success: false,
      error: message,
    } as ApiResponseDto<null>);
  }

  // Unknown errors
  return res.status(500).json({
    success: false,
    error: "Internal server error",
  } as ApiResponseDto<null>);
};

// Wrapper for async route handlers
export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

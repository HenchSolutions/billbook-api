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

function isHttpError(error: unknown): error is Error & { status: number } {
  const status = (error as { status?: unknown } | null)?.status;
  return error instanceof Error && typeof status === "number" && status >= 400 && status < 500;
}

export const errorHandler = (error: unknown, req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof ZodError) {
    const formattedErrors = error.issues.map((err) => ({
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

  if (error instanceof ApiError) {
    return res.status(error.statusCode).json(
      errBody(req, {
        success: false,
        error: error.message,
        details: error.details,
      })
    );
  }

  // Express could not read the request: broken JSON, too large, bad URL encoding.
  if (isHttpError(error)) {
    return res.status(error.status).json(
      errBody(req, {
        success: false,
        error:
          error.status === 413 ? "The request is too large." : "The request could not be read.",
      })
    );
  }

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

  const rid = req.requestId ?? "—";
  console.error(
    `[${rid}] [API ${req.method} ${req.originalUrl ?? req.url}] Non-Error thrown:`,
    error
  );
  return res.status(500).json(errBody(req, { success: false, error: "Internal server error" }));
};

export const asyncHandler = (
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};

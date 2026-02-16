import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { config } from "../config.js";
import { ApiError } from "../constants/index.js";
import { ApiResponseDto } from "../dtos/index.js";

export const errorHandler = (error: unknown, _req: Request, res: Response, _next: NextFunction) => {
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

  // Standard errors
  if (error instanceof Error) {
    const statusCode = 500;
    const message = config.isDev ? error.message : "Internal server error";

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

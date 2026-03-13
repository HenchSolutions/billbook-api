import { Request } from "express";
import { ApiError, ErrorCode } from "../constants/index.js";
import { IJWTPayload } from "../interfaces/index.js";

const DEFAULT_MAX_LIMIT = 200;
const DEFAULT_LIMIT = 100;

export function parseQueryLimitOffset(
  req: Request,
  defaultLimit: number = DEFAULT_LIMIT,
  maxLimit: number = DEFAULT_MAX_LIMIT
): { limit: number; offset: number } {
  const rawLimit = req.query.limit;
  const rawOffset = req.query.offset;
  const limit =
    rawLimit != null && rawLimit !== ""
      ? Math.min(Math.max(1, parseInt(String(rawLimit), 10) || defaultLimit), maxLimit)
      : defaultLimit;
  const offset =
    rawOffset != null && rawOffset !== "" ? Math.max(0, parseInt(String(rawOffset), 10) || 0) : 0;
  return { limit, offset };
}

export function parseQueryNumber(req: Request, key: string): number | undefined {
  const raw = req.query[key];
  if (raw == null || raw === "") return undefined;
  const n = parseInt(String(raw), 10);
  return Number.isFinite(n) ? n : undefined;
}

export function parseQueryString(req: Request, key: string): string | undefined {
  const raw = req.query[key];
  if (raw == null || raw === "") return undefined;
  const s = String(raw).trim();
  return s === "" ? undefined : s;
}

export function parseQueryBoolean(req: Request, key: string): boolean {
  const raw = req.query[key];
  return raw === "true" || raw === "1";
}

export function getBusinessId(req: Request): number {
  if (req.businessId == null) {
    throw new ApiError(401, "Authentication required", {
      code: ErrorCode.UNAUTHORIZED,
    });
  }
  return req.businessId;
}

export function getUserId(req: Request): number {
  if (req.userId == null) {
    throw new ApiError(401, "Authentication required", {
      code: ErrorCode.UNAUTHORIZED,
    });
  }
  return req.userId;
}

export function getUser(req: Request): IJWTPayload {
  if (!req.user) {
    throw new ApiError(401, "Authentication required", {
      code: ErrorCode.UNAUTHORIZED,
    });
  }
  return req.user;
}

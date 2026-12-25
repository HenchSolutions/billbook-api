import { ApiError, ErrorCode } from "../constants/index.js";

/**
 * Parse a URL path segment as a positive integer resource id.
 *
 * Use for all `:invoiceId`, `:itemId`, etc. Non-numeric values (e.g. when a static
 * path like `/next` was mistakenly registered after `/:id`) produce **400** with a
 * clear message instead of passing `NaN` into SQL (22P02) or wrong handlers.
 */
export function parsePathId(raw: string | string[] | undefined, paramName: string): number {
  if (typeof raw !== "string" || raw === "") {
    throw new ApiError(400, `Missing ${paramName}`, { code: ErrorCode.BAD_REQUEST });
  }
  if (!/^\d+$/.test(raw)) {
    throw new ApiError(400, `Invalid ${paramName}: must be a positive integer`, {
      code: ErrorCode.BAD_REQUEST,
    });
  }
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new ApiError(400, `Invalid ${paramName}`, { code: ErrorCode.BAD_REQUEST });
  }
  return n;
}

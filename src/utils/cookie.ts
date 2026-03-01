import type { Request } from "express";

/** Cookie name for access token (frontend may send it instead of Authorization header). */
export const ACCESS_TOKEN_COOKIE_NAME = "token";

/** Cookie name for refresh token (frontend may send it with POST /auth/refresh-token). */
export const REFRESH_TOKEN_COOKIE_NAME = "refreshToken";

/**
 * Read a cookie value from the request. Supports optional quotes around value.
 * Used for token and refreshToken when frontend stores them in cookies.
 */
export function getCookie(req: Request, name: string): string | null {
  const cookieHeader = req.headers.cookie;
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const [key, ...valueParts] = pair.split("=").map((s) => s.trim());
    if (key === name && valueParts.length > 0) {
      const value = valueParts.join("=").replace(/^"|"$/g, "");
      return value || null;
    }
  }
  return null;
}

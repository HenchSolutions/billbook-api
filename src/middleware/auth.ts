import { eq, and } from "drizzle-orm";
import { NextFunction, Request, Response } from "express";
import { ApiError, ErrorCode } from "../constants/index.js";
import { db } from "../db/client.js";
import { businessUsers } from "../db/schema/index.js";
import { IJWTPayload } from "../interfaces/index.js";
import { ACCESS_TOKEN_COOKIE_NAME, getCookie } from "../utils/cookie.js";
import { verifyAccessToken } from "../utils/jwt.js";

function getAccessTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim() || null;
  }
  return getCookie(req, ACCESS_TOKEN_COOKIE_NAME);
}

// Augment Express Request type with user data
declare global {
  namespace Express {
    interface Request {
      user?: IJWTPayload;
      businessId?: number;
      userId?: number;
    }
  }
}

export const authenticateUser = (req: Request, _res: Response, next: NextFunction) => {
  try {
    const token = getAccessTokenFromRequest(req);
    if (!token) {
      return next(
        new ApiError(401, "Missing or invalid authorization header or token cookie", {
          code: ErrorCode.UNAUTHORIZED,
        })
      );
    }

    const payload = verifyAccessToken(token);

    req.user = payload;
    req.userId = payload.userId;
    req.businessId = payload.businessId;

    next();
  } catch (error) {
    if (error instanceof ApiError) {
      return next(error);
    }
    next(
      new ApiError(401, "Invalid or expired token", {
        code: ErrorCode.UNAUTHORIZED,
      })
    );
  }
};

export const authorizeRole = (...allowedRoles: string[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new ApiError(401, "User not authenticated", { code: ErrorCode.UNAUTHORIZED }));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, "Insufficient permissions", { code: ErrorCode.FORBIDDEN }));
    }

    next();
  };
};

/**
 * Middleware that verifies the user still belongs to the business in JWT.
 * Protects against stale tokens after user removal from a business.
 */
export const enforceBusinessScope = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    if (!req.user || !req.businessId || !req.userId) {
      return next(new ApiError(401, "User not authenticated", { code: ErrorCode.UNAUTHORIZED }));
    }

    const membership = await db
      .select()
      .from(businessUsers)
      .where(
        and(
          eq(businessUsers.business_id, req.businessId),
          eq(businessUsers.user_id, req.userId),
          eq(businessUsers.is_active, true)
        )
      )
      .limit(1);

    if (membership.length === 0) {
      return next(
        new ApiError(403, "You no longer have access to this business", {
          code: ErrorCode.FORBIDDEN,
        })
      );
    }

    // Refresh role from DB in case it changed since token was issued
    req.user.role = membership[0].role as "OWNER" | "STAFF";

    next();
  } catch (err) {
    console.error("enforceBusinessScope:", err);
    next(err instanceof ApiError ? err : new ApiError(500, "Failed to verify business access"));
  }
};

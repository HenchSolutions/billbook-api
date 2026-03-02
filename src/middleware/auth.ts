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

export const authenticateUser = (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = getAccessTokenFromRequest(req);
    if (!token) {
      throw new ApiError(401, "Missing or invalid authorization header or token cookie", {
        code: ErrorCode.UNAUTHORIZED,
      });
    }

    const payload = verifyAccessToken(token);

    req.user = payload;
    req.userId = payload.userId;
    req.businessId = payload.businessId;

    next();
  } catch (error) {
    if (error instanceof ApiError) {
      res.status(error.statusCode).json({
        success: false,
        error: error.message,
      });
      return;
    }
    res.status(401).json({
      success: false,
      error: "Invalid or expired token",
      code: ErrorCode.UNAUTHORIZED,
    });
  }
};

export const authorizeRole = (...allowedRoles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: "User not authenticated",
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({
        success: false,
        error: "Insufficient permissions",
        code: ErrorCode.FORBIDDEN,
      });
      return;
    }

    next();
  };
};

export const optionalAuth = (req: Request, _res: Response, next: NextFunction) => {
  try {
    const token = getAccessTokenFromRequest(req);
    if (token) {
      const payload = verifyAccessToken(token);
      req.user = payload;
      req.userId = payload.userId;
      req.businessId = payload.businessId;
    }
  } catch {
    // Silently ignore auth errors for optional auth
  }
  next();
};

/**
 * Middleware that verifies the user still belongs to the business in JWT.
 * Protects against stale tokens after user removal from a business.
 */
export const enforceBusinessScope = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user || !req.businessId || !req.userId) {
      res.status(401).json({
        success: false,
        error: "User not authenticated",
      });
      return;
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
      res.status(403).json({
        success: false,
        error: "You no longer have access to this business",
        code: ErrorCode.FORBIDDEN,
      });
      return;
    }

    // Refresh role from DB in case it changed since token was issued
    req.user.role = membership[0].role as "OWNER" | "STAFF";

    next();
  } catch (err) {
    console.error("enforceBusinessScope:", err);
    res.status(500).json({
      success: false,
      error: "Failed to verify business access",
    });
  }
};

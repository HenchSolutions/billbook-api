import { and, eq } from "drizzle-orm";
import { NextFunction, Request, Response } from "express";
import { ApiError, ErrorCode } from "../constants/index.js";
import { ALL_PAGE_PERMISSION_KEYS, FULL_PERMISSION_KEY_SET } from "../constants/permissions.js";
import type { PermissionKey } from "../constants/permissions.js";
import { db } from "../db/client.js";
import { businessUsers } from "../db/schema/index.js";
import { ACCESS_TOKEN_COOKIE_NAME, getCookie } from "../utils/cookie.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { loadStaffPermissionKeysForBusiness } from "../utils/permission-scope.js";

export function getAccessTokenFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim() || null;
  }
  return getCookie(req, ACCESS_TOKEN_COOKIE_NAME);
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

function checkPermissions(
  req: Request,
  mode: "all" | "any",
  keys: PermissionKey[]
): true | ApiError {
  if (!req.user) {
    return new ApiError(401, "User not authenticated", { code: ErrorCode.UNAUTHORIZED });
  }
  const granted = req.permissionKeys;
  if (!granted) {
    return new ApiError(500, "Permissions not initialized", { code: ErrorCode.BAD_REQUEST });
  }
  const allowed =
    mode === "all" ? keys.every((k) => granted.has(k)) : keys.some((k) => granted.has(k));
  if (!allowed) {
    return new ApiError(403, "Insufficient permissions", { code: ErrorCode.FORBIDDEN });
  }
  return true;
}

export const requirePermission = (...keys: PermissionKey[]) => {
  const middleware = (req: Request, _res: Response, next: NextFunction) => {
    const result = checkPermissions(req, "all", keys);
    if (result !== true) return next(result);
    next();
  };
  return Object.assign(middleware, {
    requiredPermissionMode: "all" as const,
    requiredPermissionKeys: keys,
  });
};

export const requireAnyPermission = (...keys: PermissionKey[]) => {
  const middleware = (req: Request, _res: Response, next: NextFunction) => {
    const result = checkPermissions(req, "any", keys);
    if (result !== true) return next(result);
    next();
  };
  return Object.assign(middleware, {
    requiredPermissionMode: "any" as const,
    requiredPermissionKeys: keys,
  });
};

/**
 * Middleware that verifies the user still belongs to the business in JWT.
 * Protects against stale tokens after user removal from a business.
 * Loads effective permission keys for STAFF from their role group.
 */
export const enforceBusinessScope = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    if (!req.user || !req.businessId || !req.userId) {
      return next(new ApiError(401, "User not authenticated", { code: ErrorCode.UNAUTHORIZED }));
    }

    const membership = await db
      .select({
        id: businessUsers.id,
        role: businessUsers.role,
        roleGroupId: businessUsers.role_group_id,
      })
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

    const row = membership[0];
    req.user.role = row.role as "OWNER" | "STAFF" | "ADMIN";

    if (row.role === "OWNER" || row.role === "ADMIN") {
      req.permissionKeys = new Set(FULL_PERMISSION_KEY_SET);
      req.roleGroupStoredKeys = [...ALL_PAGE_PERMISSION_KEYS];
    } else if (row.role === "STAFF") {
      if (row.roleGroupId == null) {
        return next(
          new ApiError(
            403,
            "No role group assigned to this membership. Contact the business owner.",
            { code: ErrorCode.FORBIDDEN }
          )
        );
      }
      const loaded = await loadStaffPermissionKeysForBusiness(req.businessId, row.roleGroupId);
      if (!loaded.ok) {
        const message =
          loaded.error === "inactive"
            ? "This role group is no longer active. Contact the business owner."
            : "Role group is not valid for this business. Contact the business owner.";
        return next(new ApiError(403, message, { code: ErrorCode.FORBIDDEN }));
      }
      req.permissionKeys = loaded.keys;
      req.roleGroupStoredKeys = loaded.storedKeys;
    } else {
      req.permissionKeys = new Set();
      req.roleGroupStoredKeys = [];
    }

    next();
  } catch (err) {
    console.error("enforceBusinessScope:", err);
    next(err instanceof ApiError ? err : new ApiError(500, "Failed to verify business access"));
  }
};

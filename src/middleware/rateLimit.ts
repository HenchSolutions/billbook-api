import { Request, Response, NextFunction } from "express";
import { verifyAccessToken } from "../utils/jwt.js";
import { getAccessTokenFromRequest } from "./auth.js";

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

const store = new Map<string, RateLimitEntry>();

const CLEANUP_INTERVAL_MS = 60 * 1000; // 1 minute
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of store) {
    if (now > entry.resetTime) {
      store.delete(key);
    }
  }
}, CLEANUP_INTERVAL_MS).unref();

/** The signed-in user, only if the token is genuine: a made-up token must not get its own allowance. */
function getVerifiedUserId(req: Request): number | null {
  const token = getAccessTokenFromRequest(req);
  if (!token) return null;
  try {
    return verifyAccessToken(token).userId;
  } catch {
    return null;
  }
}

/**
 * In-memory limiter. Each `bucket` counts separately, so normal use can't lock people out of sign-in.
 * With `maxPerUser`, signed-in requests count per user instead of per IP address.
 */
export const rateLimit = (
  windowMs: number,
  maxPerIp: number,
  { bucket, maxPerUser }: { bucket: string; maxPerUser?: number }
) => {
  return (req: Request, res: Response, next: NextFunction) => {
    const userId = maxPerUser != null ? getVerifiedUserId(req) : null;
    const maxRequests = userId != null && maxPerUser != null ? maxPerUser : maxPerIp;
    const key = `${bucket}:${userId != null ? `user:${userId}` : `ip:${req.ip ?? "unknown"}`}`;
    const now = Date.now();

    let entry = store.get(key);

    if (!entry || now > entry.resetTime) {
      entry = { count: 0, resetTime: now + windowMs };
      store.set(key, entry);
    }

    entry.count++;

    res.setHeader("X-RateLimit-Limit", maxRequests);
    res.setHeader("X-RateLimit-Remaining", Math.max(0, maxRequests - entry.count));
    res.setHeader("X-RateLimit-Reset", Math.ceil(entry.resetTime / 1000));

    if (entry.count > maxRequests) {
      res.status(429).json({
        success: false,
        error: "Too many requests, please try again later",
        requestId: req.requestId,
      });
      return;
    }

    if (entry.count === maxRequests - 5) {
      res.setHeader("X-RateLimit-Warning", "true");
    }

    next();
  };
};

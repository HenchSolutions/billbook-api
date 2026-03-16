import { AsyncLocalStorage } from "async_hooks";
import type { Request } from "express";

export type RequestContext = {
  ip?: string;
  userAgent?: string;
};

const asyncLocalStorage = new AsyncLocalStorage<RequestContext>();

/**
 * Get client IP from request, respecting proxies (X-Forwarded-For).
 * Truncate to 45 chars to fit varchar(50) audit column.
 */
export function getClientIp(req: Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (forwarded) {
    const first = typeof forwarded === "string" ? forwarded.split(",")[0] : forwarded[0];
    const ip = (first ?? "").trim();
    if (ip) return ip.slice(0, 45);
  }
  const ip = req.ip ?? req.socket?.remoteAddress ?? "";
  return ip.slice(0, 45);
}

export function getRequestContext(): RequestContext | undefined {
  return asyncLocalStorage.getStore();
}

export function getClientIpFromContext(): string | null {
  const ctx = asyncLocalStorage.getStore();
  return ctx?.ip ?? null;
}

/**
 * Run a handler with request context (ip, userAgent) so audit and other code can read it.
 * Use this in middleware that wraps API routes.
 */
export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return asyncLocalStorage.run(context, fn);
}

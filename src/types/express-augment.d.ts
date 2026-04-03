import type { IJWTPayload } from "../interfaces/index.js";

export {};

declare global {
  namespace Express {
    interface Request {
      /** Set by requestIdMiddleware on every request. */
      requestId: string;
      /** Set by authenticateUser middleware. */
      user?: IJWTPayload;
      /** Shorthand from JWT payload — set by authenticateUser. */
      businessId?: number;
      /** Shorthand from JWT payload — set by authenticateUser. */
      userId?: number;
    }
    /** Merged into `res.locals` — use for response correlation without passing `req` everywhere. */
    interface Locals {
      requestId: string;
    }
  }
}

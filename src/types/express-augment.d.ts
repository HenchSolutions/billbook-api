export {};

declare global {
  namespace Express {
    interface Request {
      /** Set by requestIdMiddleware on every request. */
      requestId: string;
    }
    /** Merged into `res.locals` — use for response correlation without passing `req` everywhere. */
    interface Locals {
      requestId: string;
    }
  }
}

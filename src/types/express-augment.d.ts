import type { IJWTPayload } from "./index.js";

export {};

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: IJWTPayload;
      businessId?: number;
      userId?: number;
    }
    interface Locals {
      requestId: string;
    }
  }
}

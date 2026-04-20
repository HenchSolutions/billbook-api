import type { IJWTPayload } from "./index.js";

export {};

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: IJWTPayload;
      businessId?: number;
      userId?: number;
      permissionKeys?: ReadonlySet<string>;
    }
    interface Locals {
      requestId: string;
    }
  }
}

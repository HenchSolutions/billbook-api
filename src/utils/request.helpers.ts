import { Request } from "express";
import { ApiError, ErrorCode } from "../constants";
import { IJWTPayload } from "../interfaces";

export function getBusinessId(req: Request): number {
  if (req.businessId == null) {
    throw new ApiError(401, "Authentication required", {
      code: ErrorCode.UNAUTHORIZED,
    });
  }
  return req.businessId;
}

export function getUserId(req: Request): number {
  if (req.userId == null) {
    throw new ApiError(401, "Authentication required", {
      code: ErrorCode.UNAUTHORIZED,
    });
  }
  return req.userId;
}

export function getUser(req: Request): IJWTPayload {
  if (!req.user) {
    throw new ApiError(401, "Authentication required", {
      code: ErrorCode.UNAUTHORIZED,
    });
  }
  return req.user;
}

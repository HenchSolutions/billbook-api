export enum ErrorCode {
  UNAUTHORIZED = "UNAUTHORIZED",
  FORBIDDEN = "FORBIDDEN",
  NOT_FOUND = "NOT_FOUND",
  BAD_REQUEST = "BAD_REQUEST",
  CONFLICT = "CONFLICT",
  INVALID_CREDENTIALS = "INVALID_CREDENTIALS",
  INVALID_OTP = "INVALID_OTP",
  PASSWORD_RESET_FAILED = "PASSWORD_RESET_FAILED",
  INVOICE_LIMIT_EXCEEDED = "INVOICE_LIMIT_EXCEEDED",
  FINALIZED_INVOICE_IMMUTABLE = "FINALIZED_INVOICE_IMMUTABLE",
  PROFILE_INCOMPLETE = "PROFILE_INCOMPLETE",
}

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    message: string,
    public details?: unknown
  ) {
    super(message);
    this.name = "ApiError";
  }
}

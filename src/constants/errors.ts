export enum ErrorCode {
  UNAUTHORIZED = "UNAUTHORIZED",
  FORBIDDEN = "FORBIDDEN",
  NOT_FOUND = "NOT_FOUND",
  BAD_REQUEST = "BAD_REQUEST",
  CONFLICT = "CONFLICT",
  INTERNAL_SERVER_ERROR = "INTERNAL_SERVER_ERROR",
  INVALID_CREDENTIALS = "INVALID_CREDENTIALS",
  INVALID_OTP = "INVALID_OTP",
  BUSINESS_LIMIT_EXCEEDED = "BUSINESS_LIMIT_EXCEEDED",
  INVOICE_LIMIT_EXCEEDED = "INVOICE_LIMIT_EXCEEDED",
  FINALIZED_INVOICE_IMMUTABLE = "FINALIZED_INVOICE_IMMUTABLE",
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

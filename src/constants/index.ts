export const RATE_LIMIT = {
  WINDOW_MS: 15 * 60 * 1000,
  MAX_REQUESTS: 100,
} as const;

export const UPLOAD = {
  MAX_SIZE: "10mb",
} as const;

export * from "./admin.js";
export * from "./errors.js";
export * from "./enums.js";
export * from "./invoice.js";
export * from "./permissions.js";

// Rate Limiting
export const RATE_LIMIT = {
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_REQUESTS: 100,
} as const;

// File Upload
export const UPLOAD = {
  MAX_SIZE: "10mb",
} as const;

// Export error classes, enums, and module constants
export * from "./admin.js";
export * from "./errors.js";
export * from "./enums.js";
export * from "./invoice.js";

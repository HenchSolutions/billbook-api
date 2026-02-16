// Rate Limiting
export const RATE_LIMIT = {
  WINDOW_MS: 15 * 60 * 1000, // 15 minutes
  MAX_REQUESTS: 100,
} as const;

// File Upload
export const UPLOAD = {
  MAX_SIZE: "10mb",
} as const;

// Export error classes and enums
export * from "./errors.js";

export const RATE_LIMIT = {
  WINDOW_MS: 15 * 60 * 1000,
  /** Per signed-in user: one screen makes several requests, so this is about 200 screens. */
  MAX_REQUESTS: 1000,
  /** Per IP address, for requests without a valid sign-in. A whole shop can share one address. */
  MAX_ANONYMOUS_REQUESTS: 300,
} as const;

export const UPLOAD = {
  MAX_SIZE: "10mb",
} as const;

export * from "./admin.js";
export * from "./errors.js";
export * from "./enums.js";
export * from "./invoice.js";
export * from "./permissions.js";

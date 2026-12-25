export interface IJWTPayload {
  userId: number;
  email: string;
  businessId: number;
  role: "OWNER" | "STAFF" | "ADMIN";
  /** The device's `user_sessions` row. Missing on tokens issued before that table existed. */
  sessionId?: string;
}

export interface ITokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

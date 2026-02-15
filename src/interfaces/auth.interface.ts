export interface IJWTPayload {
  userId: number;
  email: string;
  businessId: number;
  role: "OWNER" | "STAFF";
}

export interface ITokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

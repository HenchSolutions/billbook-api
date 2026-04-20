export interface CurrentUserResponseDto {
  user: {
    id: number;
    email: string;
    firstName: string | null;
    lastName: string | null;
    /** System membership: OWNER, STAFF (team member), or ADMIN (platform). */
    role: "OWNER" | "STAFF" | "ADMIN";
    /** Custom role group in this business; null for OWNER/ADMIN or if unassigned. */
    roleGroupId: number | null;
    roleGroupName: string | null;
    /** Effective permission keys for this business (OWNER/ADMIN = full catalog). */
    permissions: string[];
  };
  business: {
    id: number;
    name: string;
    organizationCode: string;
    signatureUrl: string | null;
    logoUrl: string | null;
    email: string | null;
    /** ISO timestamp when trial/access validity ends; null means no fixed end (e.g. legacy). */
    validityEnd: string | null;
  };
}

export interface RequestOtpResponseDto {
  success: boolean;
  message: string;
  email: string;
  expiresIn: number; // milliseconds
}

export interface VerifySignupOtpResponseDto {
  success: boolean;
  message: string;
  user: {
    id: number;
    email: string;
    firstName: string | null;
    lastName: string | null;
  };
  business: {
    id: number;
    name: string;
    organizationCode: string;
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
    expiresIn: string;
  };
}

export interface VerifyLoginOtpResponseDto {
  success: boolean;
  message: string;
  user: {
    id: number;
    email: string;
    firstName: string | null;
    lastName: string | null;
  };
  business: {
    id: number;
    name: string;
    organizationCode: string;
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
    expiresIn: string;
  };
}

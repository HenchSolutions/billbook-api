// Auth DTOs
export interface CurrentUserResponseDto {
  userId: number;
  email: string;
  organizationCode: string;
  role: "OWNER" | "STAFF";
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

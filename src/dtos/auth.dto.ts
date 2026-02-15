// Auth DTOs
export interface AuthResponseDto {
  user: {
    id: number;
    email: string;
    firstName: string | null;
    lastName: string | null;
  };
  business: {
    id: number;
    name?: string;
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
    expiresIn: string;
  };
}

export interface CurrentUserResponseDto {
  userId: number;
  email: string;
  businessId: number;
  role: "OWNER" | "STAFF";
}

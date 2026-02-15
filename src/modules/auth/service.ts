import { ApiError, ErrorCode } from "../../constants";
import { IJWTPayload, ITokenPair } from "../../interfaces";
import { hashPassword, verifyPassword } from "../../utils/hash";
import { createTokenPair } from "../../utils/jwt";
import { authRepository } from "./repository";

export class AuthService {
  async signup(
    email: string,
    password: string,
    firstName: string | undefined,
    lastName: string | undefined,
    businessName: string
  ): Promise<{
    user: { id: number; email: string; firstName: string | null; lastName: string | null };
    tokens: ITokenPair;
    business: { id: number; name: string };
  }> {
    const existingUser = await authRepository.getUserByEmail(email);
    if (existingUser) {
      throw new ApiError(409, "User already exists", {
        code: ErrorCode.CONFLICT,
      });
    }

    const passwordHash = await hashPassword(password);

    const { user, business } = await authRepository.createUserWithBusiness(
      { email, passwordHash, firstName, lastName },
      businessName
    );

    const payload: IJWTPayload = {
      userId: user.id,
      email: user.email,
      businessId: business.id,
      role: "OWNER",
    };

    const tokens = createTokenPair(payload);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
      },
      tokens,
      business: {
        id: business.id,
        name: business.name,
      },
    };
  }

  async login(
    email: string,
    password: string
  ): Promise<{
    user: { id: number; email: string; firstName: string | null; lastName: string | null };
    tokens: ITokenPair;
    business: { id: number };
  }> {
    const user = await authRepository.getUserByEmail(email);
    if (!user) {
      throw new ApiError(401, "Invalid credentials", {
        code: ErrorCode.INVALID_CREDENTIALS,
      });
    }

    const isPasswordValid = await verifyPassword(password, user.password_hash);
    if (!isPasswordValid) {
      throw new ApiError(401, "Invalid credentials", {
        code: ErrorCode.INVALID_CREDENTIALS,
      });
    }

    if (!user.is_active) {
      throw new ApiError(403, "User account is inactive", {
        code: ErrorCode.FORBIDDEN,
      });
    }

    const businessUser = await authRepository.getUserBusinesses(user.id);
    if (businessUser.length === 0) {
      throw new ApiError(403, "User has no associated business", {
        code: ErrorCode.FORBIDDEN,
      });
    }

    const primaryBusinessUser = businessUser[0];

    const payload: IJWTPayload = {
      userId: user.id,
      email: user.email,
      businessId: primaryBusinessUser.business_id,
      role: primaryBusinessUser.role as "OWNER" | "STAFF",
    };

    const tokens = createTokenPair(payload);

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
      },
      tokens,
      business: {
        id: primaryBusinessUser.business_id,
      },
    };
  }
}

export const authService = new AuthService();

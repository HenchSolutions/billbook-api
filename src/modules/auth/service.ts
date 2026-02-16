import { ApiError, ErrorCode } from "../../constants/index.js";
import { IJWTPayload, ITokenPair } from "../../interfaces/index.js";
import { hashPassword, hashToken, verifyPassword } from "../../utils/hash.js";
import { createTokenPair, verifyRefreshToken } from "../../utils/jwt.js";
import { subscriptionRepository } from "../subscription/repository.js";
import { authRepository } from "./repository.js";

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

    // Automatically assign free subscription to new businesses
    try {
      const freePlan = await subscriptionRepository.getFreePlan();
      if (freePlan) {
        const now = new Date();
        const endDate = new Date(now);
        endDate.setFullYear(endDate.getFullYear() + 100); // Free plan valid for 100 years

        await subscriptionRepository.createSubscription({
          businessId: business.id,
          planId: freePlan.id,
          status: "ACTIVE",
          startDate: now,
          endDate: endDate,
        });
      }
    } catch (error) {
      // Log error but don't fail signup if subscription creation fails
      console.error("Failed to create free subscription:", error);
    }

    const payload: IJWTPayload = {
      userId: user.id,
      email: user.email,
      businessId: business.id,
      role: "OWNER",
    };

    const tokens = createTokenPair(payload);

    // WHY: Store hashed refresh token in DB so we can validate + rotate on refresh
    await authRepository.storeRefreshTokenHash(user.id, hashToken(tokens.refreshToken));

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
    business: { id: number; name: string };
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

    // Fetch business name to satisfy Swagger AuthResponse schema
    const business = await authRepository.getBusinessById(primaryBusinessUser.business_id);
    if (!business) {
      throw new ApiError(500, "Associated business not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    const payload: IJWTPayload = {
      userId: user.id,
      email: user.email,
      businessId: primaryBusinessUser.business_id,
      role: primaryBusinessUser.role as "OWNER" | "STAFF",
    };

    const tokens = createTokenPair(payload);

    // WHY: Store hashed refresh token in DB — one active token per user
    await authRepository.storeRefreshTokenHash(user.id, hashToken(tokens.refreshToken));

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

  /**
   * Rotate a refresh token: validate the old token against DB, issue a new pair,
   * and store the new refresh token hash. The old token is implicitly invalidated
   * because we overwrite the stored hash.
   * WHY: Token rotation limits the blast radius of a leaked refresh token.
   */
  async rotateRefreshToken(oldRefreshToken: string): Promise<{ tokens: ITokenPair }> {
    // 1. Verify JWT signature + expiry
    const payload = verifyRefreshToken(oldRefreshToken);

    // 2. Validate the token matches what's stored in the DB
    const user = await authRepository.getUserById(payload.userId);
    if (!user || !user.is_active) {
      throw new ApiError(401, "User not found or inactive", {
        code: ErrorCode.INVALID_CREDENTIALS,
      });
    }

    const incomingHash = hashToken(oldRefreshToken);
    if (user.refresh_token_hash !== incomingHash) {
      // Token is valid JWT but doesn't match DB — likely a reuse of a rotated-out token.
      // Invalidate all refresh tokens for this user as a security precaution.
      await authRepository.clearRefreshTokenHash(user.id);
      throw new ApiError(401, "Refresh token has been revoked", {
        code: ErrorCode.INVALID_CREDENTIALS,
      });
    }

    // 3. Issue new token pair
    const newPayload: IJWTPayload = {
      userId: payload.userId,
      email: payload.email,
      businessId: payload.businessId,
      role: payload.role,
    };
    const newTokens = createTokenPair(newPayload);

    // 4. Store hashed new refresh token — old one is now invalid
    await authRepository.storeRefreshTokenHash(user.id, hashToken(newTokens.refreshToken));

    return { tokens: newTokens };
  }

  /**
   * Invalidate the user's refresh token on logout.
   */
  async logout(userId: number): Promise<void> {
    await authRepository.clearRefreshTokenHash(userId);
  }
}

export const authService = new AuthService();

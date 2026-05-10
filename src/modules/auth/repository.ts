import { eq, and, desc } from "drizzle-orm";
import { db } from "../../db/client.js";
import {
  users,
  businesses,
  businessUsers,
  otpTokens,
  passwordResetTokens,
  userLoginLog,
} from "../../db/schema/index.js";
import { CodeGenerator } from "../../utils/code-generator.js";
import { seedDefaultBusinessSettings } from "../business/settings.repository.js";
import { seedDefaultRoleGroupForBusiness } from "../role-groups/seed.js";

interface CreateUserData {
  email: string;
  passwordHash: string;
  firstName?: string;
  lastName?: string;
}

interface SignupTransactionResult {
  user: typeof users.$inferSelect;
  business: typeof businesses.$inferSelect;
}

export class AuthRepository {
  async getUserByEmail(email: string) {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    return result[0];
  }

  async getUserById(id: number) {
    const result = await db.select().from(users).where(eq(users.id, id)).limit(1);

    return result[0];
  }

  async getBusinessUser(
    businessId: number,
    userId: number,
    opts?: { activeMembershipOnly?: boolean }
  ) {
    const conditions = [
      eq(businessUsers.business_id, businessId),
      eq(businessUsers.user_id, userId),
    ];
    if (opts?.activeMembershipOnly) {
      conditions.push(eq(businessUsers.is_active, true));
    }
    const result = await db
      .select()
      .from(businessUsers)
      .where(and(...conditions))
      .limit(1);

    return result[0];
  }

  async getUserBusinesses(userId: number) {
    const result = await db.select().from(businessUsers).where(eq(businessUsers.user_id, userId));

    return result;
  }

  async getBusinessById(businessId: number) {
    const result = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
    return result[0] ?? null;
  }

  /**
   * Store the SHA-256 hash of a refresh token for a user.
   * WHY: One active refresh token per user — storing the new hash
   * implicitly invalidates any previous token.
   */
  async storeRefreshTokenHash(userId: number, tokenHash: string) {
    await db
      .update(users)
      .set({ refresh_token_hash: tokenHash, updated_at: new Date() })
      .where(eq(users.id, userId));
  }

  /**
   * Clear the refresh token hash (used on logout or token invalidation).
   */
  async clearRefreshTokenHash(userId: number) {
    await db
      .update(users)
      .set({ refresh_token_hash: null, updated_at: new Date() })
      .where(eq(users.id, userId));
  }

  async updateUserPasswordHash(userId: number, passwordHash: string) {
    await db
      .update(users)
      .set({ password_hash: passwordHash, updated_at: new Date() })
      .where(eq(users.id, userId));
  }

  /**
   * Creates a user, business, and business-user mapping atomically.
   * All DB writes go through this single transactional method.
   */
  async createUserWithBusiness(
    userData: CreateUserData,
    businessName: string,
    opts?: { createdBy?: number; createdIp?: string; validityEnd?: Date; phone?: string }
  ): Promise<SignupTransactionResult> {
    return await db.transaction(async (tx) => {
      const [newUser] = await tx
        .insert(users)
        .values({
          email: userData.email,
          password_hash: userData.passwordHash,
          first_name: userData.firstName,
          last_name: userData.lastName,
          is_active: true,
        })
        .returning();

      const [newBusiness] = await tx
        .insert(businesses)
        .values({
          owner_id: newUser.id,
          name: businessName,
          organization_code: CodeGenerator.generateOrgCode(),
          country: "India",
          tax_type: "GST",
          financial_year_start: 4,
          is_active: true,
          created_by: opts?.createdBy ?? newUser.id,
          created_ip: opts?.createdIp ?? null,
          validity_end: opts?.validityEnd ?? null,
          phone: opts?.phone ?? null,
        })
        .returning();

      await tx.insert(businessUsers).values({
        business_id: newBusiness.id,
        user_id: newUser.id,
        role: "OWNER",
        is_active: true,
      });

      await seedDefaultBusinessSettings(tx, newBusiness.id, newBusiness.financial_year_start);
      await seedDefaultRoleGroupForBusiness(tx, newBusiness.id);

      return { user: newUser, business: newBusiness };
    });
  }

  async updateLastLoginAt(userId: number) {
    await db
      .update(users)
      .set({ last_login_at: new Date(), updated_at: new Date() })
      .where(eq(users.id, userId));
  }

  async insertLoginLog(
    userId: number,
    opts?: { ipAddress?: string; userAgent?: string; success?: boolean }
  ) {
    await db.insert(userLoginLog).values({
      user_id: userId,
      ip_address: opts?.ipAddress ?? null,
      user_agent: opts?.userAgent ?? null,
      success: opts?.success ?? true,
    });
  }

  /**
   * Store OTP for email verification (signup or login)
   */
  async storeOtp(
    email: string,
    otp: string,
    purpose: "SIGNUP" | "LOGIN" | "RESET_PASSWORD",
    expiresAt: Date,
    userId?: number
  ) {
    await db.insert(otpTokens).values({
      email: email.toLowerCase(),
      otp,
      purpose,
      user_id: userId,
      expires_at: expiresAt,
    });
  }

  /**
   * Get the latest valid OTP for an email
   */
  async getValidOtp(email: string, purpose: "SIGNUP" | "LOGIN" | "RESET_PASSWORD") {
    const result = await db
      .select()
      .from(otpTokens)
      .where(and(eq(otpTokens.email, email.toLowerCase()), eq(otpTokens.purpose, purpose)))
      .orderBy(desc(otpTokens.created_at))
      .limit(1);

    return result[0] ?? null;
  }

  /**
   * Clear OTP after verification
   */
  async clearOtp(email: string, purpose: "SIGNUP" | "LOGIN" | "RESET_PASSWORD") {
    await db
      .delete(otpTokens)
      .where(and(eq(otpTokens.email, email.toLowerCase()), eq(otpTokens.purpose, purpose)));
  }

  /** Ensure only one active password-reset token per user. */
  async clearPasswordResetTokensForUser(userId: number) {
    await db.delete(passwordResetTokens).where(eq(passwordResetTokens.user_id, userId));
  }

  async storePasswordResetTokenHash(userId: number, tokenHash: string, expiresAt: Date) {
    await db.insert(passwordResetTokens).values({
      user_id: userId,
      token_hash: tokenHash,
      expires_at: expiresAt,
      used_at: null,
    });
  }

  async getValidPasswordResetTokenByHash(tokenHash: string) {
    const rows = await db
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.token_hash, tokenHash))
      .limit(1);
    return rows[0] ?? null;
  }

  async markPasswordResetTokenUsed(id: number) {
    await db
      .update(passwordResetTokens)
      .set({ used_at: new Date() })
      .where(eq(passwordResetTokens.id, id));
  }

  /**
   * Get business by organization code
   */
  async getBusinessByOrgCode(organizationCode: string) {
    const result = await db
      .select()
      .from(businesses)
      .where(eq(businesses.organization_code, organizationCode))
      .limit(1);

    return result[0] ?? null;
  }

  /**
   * Update user email verification status
   */
  async markEmailVerified(userId: number) {
    await db
      .update(users)
      .set({ email_verified_at: new Date(), updated_at: new Date() })
      .where(eq(users.id, userId));
  }
}

export const authRepository = new AuthRepository();

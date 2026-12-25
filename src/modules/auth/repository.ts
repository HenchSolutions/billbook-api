import { eq, and, desc, lt, or } from "drizzle-orm";
import { db } from "../../db/client.js";
import {
  users,
  businesses,
  businessUsers,
  otpTokens,
  passwordResetTokens,
  userLoginLog,
  userSessions,
} from "../../db/schema/index.js";
import { CodeGenerator } from "../../utils/code-generator.js";
import { seedDefaultBusinessSettings } from "../business/settings.repository.js";
import { seedDefaultRoleGroupForBusiness } from "../role-groups/seed.js";

/** One row per try at a code; `email` holds the code's row id. */
const OTP_ATTEMPT_PURPOSE = "ATTEMPT";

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

  async getBusinessById(businessId: number) {
    const result = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
    return result[0] ?? null;
  }

  /** Signs in one more device; other devices stay signed in. */
  async createSession(session: typeof userSessions.$inferInsert) {
    await db
      .delete(userSessions)
      .where(
        and(eq(userSessions.user_id, session.user_id), lt(userSessions.expires_at, new Date()))
      );
    await db.insert(userSessions).values(session);
  }

  async getSessionByTokenHash(userId: number, tokenHash: string) {
    const result = await db
      .select()
      .from(userSessions)
      .where(and(eq(userSessions.user_id, userId), eq(userSessions.refresh_token_hash, tokenHash)))
      .limit(1);
    return result[0] ?? null;
  }

  /** False if the old token was already swapped, so one token can't be used twice at once. */
  async rotateSessionToken(id: string, oldHash: string, newHash: string, expiresAt: Date) {
    const result = await db
      .update(userSessions)
      .set({ refresh_token_hash: newHash, expires_at: expiresAt, updated_at: new Date() })
      .where(and(eq(userSessions.id, id), eq(userSessions.refresh_token_hash, oldHash)))
      .returning({ id: userSessions.id });
    return result.length > 0;
  }

  /** Signs one device out. */
  async deleteSession(userId: number, sessionId: string) {
    await db
      .delete(userSessions)
      .where(and(eq(userSessions.user_id, userId), eq(userSessions.id, sessionId)));
  }

  /** Signs the user out on every device. */
  async deleteAllSessions(userId: number) {
    await db.delete(userSessions).where(eq(userSessions.user_id, userId));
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
   * Save one try at a code and return how many it has had, this one included. Saved before the code
   * is checked, so guesses sent at the same moment are all counted.
   */
  async countOtpAttempt(otpRecord: typeof otpTokens.$inferSelect): Promise<number> {
    const attempt = and(
      eq(otpTokens.purpose, OTP_ATTEMPT_PURPOSE),
      eq(otpTokens.email, `${otpRecord.id}`)
    );
    await db.insert(otpTokens).values({
      email: `${otpRecord.id}`,
      otp: "",
      purpose: OTP_ATTEMPT_PURPOSE,
      expires_at: otpRecord.expires_at,
    });
    return db.$count(otpTokens, attempt);
  }

  /**
   * Clear OTP after verification
   */
  async clearOtp(email: string, purpose: "SIGNUP" | "LOGIN" | "RESET_PASSWORD") {
    await db
      .delete(otpTokens)
      .where(
        or(
          and(eq(otpTokens.email, email.toLowerCase()), eq(otpTokens.purpose, purpose)),
          and(eq(otpTokens.purpose, OTP_ATTEMPT_PURPOSE), lt(otpTokens.expires_at, new Date()))
        )
      );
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

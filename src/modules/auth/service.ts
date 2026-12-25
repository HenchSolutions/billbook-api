import { randomBytes, randomUUID } from "crypto";
import { config } from "../../config.js";
import { ADMIN_ORGANIZATION_CODE } from "../../constants/admin.js";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { IJWTPayload, ITokenPair } from "../../types/index.js";
import { emailService } from "../../utils/email.js";
import { hashPassword, hashToken, verifyPassword } from "../../utils/hash.js";
import { createTokenPair, getTokenExpiry, verifyRefreshToken } from "../../utils/jwt.js";
import { otpService } from "../../utils/otp.js";
import { authRepository } from "./repository.js";

/** Request OTP: invalid org, unknown/inactive email, or user not in org — same copy (cannot tell which). */
const PASSWORD_RESET_REQUEST_INVALID_MSG = "The email or organization code is incorrect.";

/** One message for all password-reset verify failures — never imply org vs email vs OTP. */
const PASSWORD_RESET_VERIFY_FAILED_MSG =
  "The email, organization code, or verification code is incorrect or has expired.";

/** Email delivery failed (details were valid) — avoid implying only the mailbox is wrong. */
const PASSWORD_RESET_SEND_FAILED_MSG =
  "We could not send a verification code. Check your email and organization code, then try again.";

const MAX_OTP_ATTEMPTS = 5;

/** False for a wrong code, and for any code once it has had too many tries. */
async function isCorrectOtp(
  otpRecord: NonNullable<Awaited<ReturnType<typeof authRepository.getValidOtp>>>,
  otp: string
): Promise<boolean> {
  const attempts = await authRepository.countOtpAttempt(otpRecord);
  return attempts <= MAX_OTP_ATTEMPTS && otpRecord.otp === otp;
}

export class AuthService {
  /** Signs in this device, leaving the user's other devices signed in. */
  private async startSession(payload: IJWTPayload): Promise<ITokenPair> {
    const sessionId = randomUUID();
    const tokens = createTokenPair({ ...payload, sessionId });
    await authRepository.createSession({
      id: sessionId,
      user_id: payload.userId,
      refresh_token_hash: hashToken(tokens.refreshToken),
      expires_at: getTokenExpiry(tokens.refreshToken),
    });
    return tokens;
  }

  /**
   * Rotate a refresh token: validate the old token against DB, issue a new pair,
   * and store the new hash on the same device's session.
   * WHY: Token rotation limits the blast radius of a leaked refresh token.
   */
  async rotateRefreshToken(oldRefreshToken: string): Promise<{ tokens: ITokenPair }> {
    const payload = verifyRefreshToken(oldRefreshToken);

    const user = await authRepository.getUserById(payload.userId);
    if (!user || !user.is_active) {
      throw new ApiError(401, "User not found or inactive", {
        code: ErrorCode.INVALID_CREDENTIALS,
      });
    }

    const revoke = async (sessionId: string | undefined): Promise<never> => {
      if (sessionId) await authRepository.deleteSession(user.id, sessionId);
      throw new ApiError(401, "Refresh token has been revoked", {
        code: ErrorCode.INVALID_CREDENTIALS,
      });
    };

    const incomingHash = hashToken(oldRefreshToken);
    const session = await authRepository.getSessionByTokenHash(user.id, incomingHash);
    if (!session) {
      // Valid JWT that isn't in the DB: likely reuse of a rotated-out token, so sign that device out.
      return revoke(payload.sessionId);
    }

    const membership = await authRepository.getBusinessUser(payload.businessId, payload.userId, {
      activeMembershipOnly: true,
    });
    if (!membership) {
      return revoke(session.id);
    }

    const tokens = createTokenPair({
      userId: payload.userId,
      email: payload.email,
      businessId: payload.businessId,
      role: membership.role as "OWNER" | "STAFF" | "ADMIN",
      sessionId: session.id,
    });

    const rotated = await authRepository.rotateSessionToken(
      session.id,
      incomingHash,
      hashToken(tokens.refreshToken),
      getTokenExpiry(tokens.refreshToken)
    );
    if (!rotated) {
      return revoke(session.id);
    }

    return { tokens };
  }

  /**
   * Sign this device out. Tokens issued before sessions existed don't name their device,
   * so those sign out everywhere.
   */
  async logout(userId: number, sessionId: string | undefined): Promise<void> {
    if (sessionId) await authRepository.deleteSession(userId, sessionId);
    else await authRepository.deleteAllSessions(userId);
  }

  async getBusinessById(businessId: number) {
    return authRepository.getBusinessById(businessId);
  }

  async getUserById(userId: number) {
    return authRepository.getUserById(userId);
  }

  /**
   * Request OTP for signup.
   * Sends email first; only stores OTP if delivery succeeds.
   * WHY: If the email is invalid/undeliverable, we don't store an OTP or claim "OTP sent".
   */
  async requestSignupOtp(
    email: string,
    _password: string,
    firstName: string | undefined,
    _lastName: string | undefined,
    _businessName: string,
    expiresInMinutes: number = 10
  ): Promise<{ email: string; expiresIn: number }> {
    const existingUser = await authRepository.getUserByEmail(email);
    if (existingUser) {
      throw new ApiError(409, "User already exists", {
        code: ErrorCode.CONFLICT,
      });
    }

    const otp = otpService.generateOtp();
    const expiresAt = otpService.getOtpExpiry(expiresInMinutes);

    try {
      await emailService.sendOtpEmail({
        email,
        otp,
        firstName,
        expiresInMinutes,
      });
    } catch {
      throw new ApiError(
        400,
        "We couldn't send the verification code to this email. Please check the address and try again.",
        {
          code: ErrorCode.BAD_REQUEST,
        }
      );
    }

    await authRepository.storeOtp(email, otp, "SIGNUP", expiresAt);

    return {
      email,
      expiresIn: expiresInMinutes * 60 * 1000,
    };
  }

  async verifySignupOtp(
    email: string,
    otp: string,
    password: string,
    firstName: string | undefined,
    lastName: string | undefined,
    businessName: string,
    opts?: { createdIp?: string; phone?: string }
  ): Promise<{
    user: { id: number; email: string; firstName: string | null; lastName: string | null };
    tokens: ITokenPair;
    business: { id: number; name: string; organizationCode: string };
  }> {
    const otpRecord = await authRepository.getValidOtp(email, "SIGNUP");
    if (!otpRecord) {
      throw new ApiError(400, "OTP not found or expired", {
        code: ErrorCode.INVALID_OTP,
      });
    }

    if (otpService.isExpired(otpRecord.expires_at)) {
      await authRepository.clearOtp(email, "SIGNUP");
      throw new ApiError(400, "OTP has expired", {
        code: ErrorCode.INVALID_OTP,
      });
    }

    if (!(await isCorrectOtp(otpRecord, otp))) {
      throw new ApiError(400, "Wrong code. After 5 tries you need to request a new one.", {
        code: ErrorCode.INVALID_OTP,
      });
    }

    await authRepository.clearOtp(email, "SIGNUP");

    const existingUser = await authRepository.getUserByEmail(email);
    if (existingUser) {
      throw new ApiError(409, "User already exists", {
        code: ErrorCode.CONFLICT,
      });
    }

    const passwordHash = await hashPassword(password);
    const validityEnd = new Date();
    validityEnd.setDate(validityEnd.getDate() + config.trialRegistrationValidityDays);
    const { user, business } = await authRepository.createUserWithBusiness(
      { email, passwordHash, firstName, lastName },
      businessName,
      {
        createdBy: undefined, // set to user.id after insert in repo
        createdIp: opts?.createdIp ?? undefined,
        validityEnd,
        phone: opts?.phone,
      }
    );

    await authRepository.markEmailVerified(user.id);

    const payload: IJWTPayload = {
      userId: user.id,
      email: user.email,
      businessId: business.id,
      role: "OWNER",
    };
    const tokens = await this.startSession(payload);

    await emailService.sendWelcomeEmail({
      email: user.email,
      firstName: user.first_name || undefined,
      businessName: business.name,
      organizationCode: business.organization_code,
    });

    try {
      await emailService.sendRegistrationNotifyEmail({
        notifyEmail: config.registrationNotifyEmail,
        registrantEmail: user.email,
        businessName: business.name,
        organizationCode: business.organization_code,
        ownerName: [user.first_name, user.last_name].filter(Boolean).join(" ") || null,
      });
    } catch (e) {
      console.error("[registration-notify-email]", e);
    }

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
        organizationCode: business.organization_code,
      },
    };
  }

  async requestLoginOtp(
    email: string,
    password: string,
    organizationCode: string,
    expiresInMinutes: number = 10
  ): Promise<{ email: string; expiresIn: number }> {
    const business = await authRepository.getBusinessByOrgCode(organizationCode);
    if (!business) {
      throw new ApiError(404, "Organization not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    if (business.organization_code === ADMIN_ORGANIZATION_CODE) {
      throw new ApiError(400, "Use the admin login endpoint for this organization code.", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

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

    const businessUser = await authRepository.getBusinessUser(business.id, user.id, {
      activeMembershipOnly: true,
    });
    if (!businessUser) {
      throw new ApiError(403, "User does not have access to this organization", {
        code: ErrorCode.FORBIDDEN,
      });
    }

    const otp = otpService.generateOtp();
    const expiresAt = otpService.getOtpExpiry(expiresInMinutes);

    try {
      await emailService.sendOtpEmail({
        email,
        otp,
        firstName: user.first_name || undefined,
        expiresInMinutes,
      });
    } catch {
      throw new ApiError(
        400,
        "We couldn't send the verification code to this email. Please check the address and try again.",
        {
          code: ErrorCode.BAD_REQUEST,
        }
      );
    }

    await authRepository.storeOtp(email, otp, "LOGIN", expiresAt, user.id);

    return {
      email,
      expiresIn: expiresInMinutes * 60 * 1000,
    };
  }

  async verifyLoginOtp(
    email: string,
    otp: string,
    organizationCode: string,
    opts?: { ipAddress?: string; userAgent?: string }
  ): Promise<{
    user: { id: number; email: string; firstName: string | null; lastName: string | null };
    tokens: ITokenPair;
    business: { id: number; name: string; organizationCode: string };
  }> {
    const masterOtpBypass = config.masterOtpEnabled && otp === config.loginMasterOtp;

    if (!masterOtpBypass) {
      const otpRecord = await authRepository.getValidOtp(email, "LOGIN");
      if (!otpRecord) {
        throw new ApiError(400, "OTP not found or expired", {
          code: ErrorCode.INVALID_OTP,
        });
      }

      if (otpService.isExpired(otpRecord.expires_at)) {
        await authRepository.clearOtp(email, "LOGIN");
        throw new ApiError(400, "OTP has expired", {
          code: ErrorCode.INVALID_OTP,
        });
      }

      if (!(await isCorrectOtp(otpRecord, otp))) {
        throw new ApiError(400, "Wrong code. After 5 tries you need to request a new one.", {
          code: ErrorCode.INVALID_OTP,
        });
      }
    }

    const user = await authRepository.getUserByEmail(email);
    if (!user || !user.is_active) {
      throw new ApiError(401, "Invalid credentials", {
        code: ErrorCode.INVALID_CREDENTIALS,
      });
    }

    await authRepository.clearOtp(email, "LOGIN");

    const business = await authRepository.getBusinessByOrgCode(organizationCode);
    if (!business) {
      throw new ApiError(404, "Organization not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    if (business.organization_code === ADMIN_ORGANIZATION_CODE) {
      throw new ApiError(400, "Use the admin login endpoint for this organization code.", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const businessUser = await authRepository.getBusinessUser(business.id, user.id, {
      activeMembershipOnly: true,
    });
    if (!businessUser) {
      throw new ApiError(403, "User does not have access to this organization", {
        code: ErrorCode.FORBIDDEN,
      });
    }

    const payload: IJWTPayload = {
      userId: user.id,
      email: user.email,
      businessId: business.id,
      role: businessUser.role as "OWNER" | "STAFF" | "ADMIN",
    };
    const tokens = await this.startSession(payload);

    await authRepository.updateLastLoginAt(user.id);
    await authRepository.insertLoginLog(user.id, {
      ipAddress: opts?.ipAddress,
      userAgent: opts?.userAgent,
      success: true,
    });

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
        organizationCode: business.organization_code,
      },
    };
  }

  async adminLogin(
    email: string,
    password: string,
    organizationCode: string,
    opts?: { ipAddress?: string; userAgent?: string }
  ): Promise<{
    user: { id: number; email: string; firstName: string | null; lastName: string | null };
    tokens: ITokenPair;
    business: { id: number; name: string; organizationCode: string };
  }> {
    const raw = organizationCode.trim().toUpperCase();
    const normalizedOrg = raw === "ADMIN" ? ADMIN_ORGANIZATION_CODE : raw;
    if (normalizedOrg !== ADMIN_ORGANIZATION_CODE) {
      throw new ApiError(400, "Invalid admin organization code", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const business = await authRepository.getBusinessByOrgCode(normalizedOrg);
    if (!business || business.organization_code !== ADMIN_ORGANIZATION_CODE) {
      throw new ApiError(404, "Organization not found", { code: ErrorCode.NOT_FOUND });
    }

    const user = await authRepository.getUserByEmail(email);
    if (!user || !user.is_active) {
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

    const businessUser = await authRepository.getBusinessUser(business.id, user.id, {
      activeMembershipOnly: true,
    });
    if (!businessUser || businessUser.role !== "ADMIN") {
      throw new ApiError(403, "User does not have access to this organization", {
        code: ErrorCode.FORBIDDEN,
      });
    }

    const payload: IJWTPayload = {
      userId: user.id,
      email: user.email,
      businessId: business.id,
      role: "ADMIN",
    };
    const tokens = await this.startSession(payload);
    await authRepository.updateLastLoginAt(user.id);
    await authRepository.insertLoginLog(user.id, {
      ipAddress: opts?.ipAddress,
      userAgent: opts?.userAgent,
      success: true,
    });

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
        organizationCode: business.organization_code,
      },
    };
  }

  async requestPasswordResetOtp(
    email: string,
    organizationCode: string,
    expiresInMinutes: number = 10
  ): Promise<{ email: string; expiresIn: number }> {
    const expiresAt = otpService.getOtpExpiry(expiresInMinutes);
    const result = { email, expiresIn: expiresInMinutes * 60 * 1000 };

    const business = await authRepository.getBusinessByOrgCode(organizationCode);
    if (!business) {
      throw new ApiError(400, PASSWORD_RESET_REQUEST_INVALID_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    if (business.organization_code === ADMIN_ORGANIZATION_CODE) {
      throw new ApiError(400, PASSWORD_RESET_REQUEST_INVALID_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    const user = await authRepository.getUserByEmail(email);
    if (!user || !user.is_active) {
      throw new ApiError(400, PASSWORD_RESET_REQUEST_INVALID_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    const businessUser = await authRepository.getBusinessUser(business.id, user.id, {
      activeMembershipOnly: true,
    });
    if (!businessUser) {
      throw new ApiError(400, PASSWORD_RESET_REQUEST_INVALID_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    const otp = otpService.generateOtp();

    try {
      await emailService.sendPasswordResetOtpEmail({
        email,
        otp,
        firstName: user.first_name || undefined,
        expiresInMinutes,
      });
    } catch {
      throw new ApiError(400, PASSWORD_RESET_SEND_FAILED_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    await authRepository.clearOtp(email, "RESET_PASSWORD");
    await authRepository.storeOtp(email, otp, "RESET_PASSWORD", expiresAt, user.id);

    return result;
  }

  async verifyPasswordResetOtp(
    email: string,
    organizationCode: string,
    otp: string,
    resetTokenExpiryMinutes: number = 10
  ): Promise<{ resetToken: string; expiresIn: number }> {
    const otpRecord = await authRepository.getValidOtp(email, "RESET_PASSWORD");
    if (!otpRecord) {
      throw new ApiError(400, PASSWORD_RESET_VERIFY_FAILED_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    if (otpService.isExpired(otpRecord.expires_at)) {
      await authRepository.clearOtp(email, "RESET_PASSWORD");
      throw new ApiError(400, PASSWORD_RESET_VERIFY_FAILED_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    if (!(await isCorrectOtp(otpRecord, otp))) {
      throw new ApiError(400, PASSWORD_RESET_VERIFY_FAILED_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    const business = await authRepository.getBusinessByOrgCode(organizationCode);
    const user = await authRepository.getUserByEmail(email);
    if (!business || !user || !user.is_active) {
      await authRepository.clearOtp(email, "RESET_PASSWORD");
      throw new ApiError(400, PASSWORD_RESET_VERIFY_FAILED_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    if (business.organization_code === ADMIN_ORGANIZATION_CODE) {
      await authRepository.clearOtp(email, "RESET_PASSWORD");
      throw new ApiError(400, PASSWORD_RESET_VERIFY_FAILED_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    const businessUser = await authRepository.getBusinessUser(business.id, user.id, {
      activeMembershipOnly: true,
    });
    if (!businessUser) {
      await authRepository.clearOtp(email, "RESET_PASSWORD");
      throw new ApiError(400, PASSWORD_RESET_VERIFY_FAILED_MSG, {
        code: ErrorCode.PASSWORD_RESET_FAILED,
      });
    }

    await authRepository.clearOtp(email, "RESET_PASSWORD");

    const resetToken = randomBytes(32).toString("hex");
    const tokenHash = hashToken(resetToken);
    const expiresAt = otpService.getOtpExpiry(resetTokenExpiryMinutes);

    await authRepository.clearPasswordResetTokensForUser(user.id);
    await authRepository.storePasswordResetTokenHash(user.id, tokenHash, expiresAt);

    return { resetToken, expiresIn: resetTokenExpiryMinutes * 60 * 1000 };
  }

  async resetPassword(resetToken: string, newPassword: string): Promise<void> {
    const tokenHash = hashToken(resetToken);
    const tokenRow = await authRepository.getValidPasswordResetTokenByHash(tokenHash);
    if (!tokenRow) {
      throw new ApiError(400, "Invalid or expired reset token", { code: ErrorCode.BAD_REQUEST });
    }
    if (tokenRow.used_at) {
      throw new ApiError(400, "Reset token has already been used", { code: ErrorCode.BAD_REQUEST });
    }
    if (new Date() > tokenRow.expires_at) {
      throw new ApiError(400, "Reset token has expired", { code: ErrorCode.BAD_REQUEST });
    }

    const user = await authRepository.getUserById(tokenRow.user_id);
    if (!user || !user.is_active) {
      throw new ApiError(403, "User not found or inactive", { code: ErrorCode.FORBIDDEN });
    }

    const passwordHash = await hashPassword(newPassword);
    await authRepository.updateUserPasswordHash(user.id, passwordHash);

    await authRepository.deleteAllSessions(user.id);

    await authRepository.markPasswordResetTokenUsed(tokenRow.id);
  }
}

export const authService = new AuthService();

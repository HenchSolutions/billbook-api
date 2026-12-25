import { Request, Response } from "express";
import { ApiError } from "../../constants/index.js";
import { pagesForCurrentUser } from "../../constants/permissions.js";
import {
  CurrentUserResponseDto,
  RequestOtpResponseDto,
  VerifySignupOtpResponseDto,
  VerifyLoginOtpResponseDto,
} from "../../dtos/index.js";
import { getCookie, REFRESH_TOKEN_COOKIE_NAME } from "../../utils/cookie.js";
import { getClientIp } from "../../utils/request-context.js";
import { getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import {
  AdminLoginSchema,
  RequestSignupOtpSchema,
  VerifySignupOtpSchema,
  RequestLoginOtpSchema,
  VerifyLoginOtpSchema,
  RefreshTokenSchema,
  RequestPasswordResetOtpSchema,
  VerifyPasswordResetOtpSchema,
  ResetPasswordSchema,
} from "../../utils/validation/index.js";
import { businessRepository } from "../business/repository.js";
import { authService } from "./service.js";

export class AuthController {
  /**
   * Request OTP for signup
   * POST /auth/signup/request-otp
   */
  async requestSignupOtp(req: Request, res: Response) {
    const validated = RequestSignupOtpSchema.parse(req.body);

    const result = await authService.requestSignupOtp(
      validated.email,
      validated.password,
      validated.firstName,
      validated.lastName,
      validated.businessName
    );

    const response: RequestOtpResponseDto = {
      success: true,
      message: "OTP sent to email",
      email: result.email,
      expiresIn: result.expiresIn,
    };

    return ResponseHelper.success(res, response, "OTP sent successfully");
  }

  /**
   * Verify OTP and complete signup
   * POST /auth/signup/verify-otp
   */
  async verifySignupOtp(req: Request, res: Response) {
    const validated = VerifySignupOtpSchema.parse(req.body);

    const result = await authService.verifySignupOtp(
      validated.email,
      validated.otp,
      validated.password,
      validated.firstName,
      validated.lastName,
      validated.businessName,
      { createdIp: getClientIp(req), phone: validated.phone }
    );

    const response: VerifySignupOtpResponseDto = {
      success: true,
      message: "User registered successfully",
      user: result.user,
      business: result.business,
      tokens: result.tokens,
    };

    return ResponseHelper.created(res, response, "User registered successfully");
  }

  /**
   * Request OTP for login
   * POST /auth/login/request-otp
   */
  async requestLoginOtp(req: Request, res: Response) {
    const validated = RequestLoginOtpSchema.parse(req.body);

    const result = await authService.requestLoginOtp(
      validated.email,
      validated.password,
      validated.organizationCode
    );

    const response: RequestOtpResponseDto = {
      success: true,
      message: "OTP sent to email",
      email: result.email,
      expiresIn: result.expiresIn,
    };

    return ResponseHelper.success(res, response, "OTP sent successfully");
  }

  /**
   * Verify OTP and complete login
   * POST /auth/login/verify-otp
   */
  async verifyLoginOtp(req: Request, res: Response) {
    const validated = VerifyLoginOtpSchema.parse(req.body);

    const result = await authService.verifyLoginOtp(
      validated.email,
      validated.otp,
      validated.organizationCode,
      { ipAddress: getClientIp(req), userAgent: req.get("user-agent") ?? undefined }
    );

    const response: VerifyLoginOtpResponseDto = {
      success: true,
      message: "Login successful",
      user: result.user,
      business: result.business,
      tokens: result.tokens,
    };

    return ResponseHelper.success(res, response, "Login successful");
  }

  /**
   * POST /auth/admin/login — password-only login for reserved admin organization code (no OTP).
   */
  async adminLogin(req: Request, res: Response) {
    const validated = AdminLoginSchema.parse(req.body);

    const result = await authService.adminLogin(
      validated.email,
      validated.password,
      validated.organizationCode,
      { ipAddress: getClientIp(req), userAgent: req.get("user-agent") ?? undefined }
    );

    const response: VerifyLoginOtpResponseDto = {
      success: true,
      message: "Login successful",
      user: result.user,
      business: result.business,
      tokens: result.tokens,
    };

    return ResponseHelper.success(res, response, "Login successful");
  }

  /**
   * Forgot password - request OTP
   * POST /auth/password/request-otp
   */
  async requestPasswordResetOtp(req: Request, res: Response) {
    const validated = RequestPasswordResetOtpSchema.parse(req.body);
    const result = await authService.requestPasswordResetOtp(
      validated.email,
      validated.organizationCode
    );
    return ResponseHelper.success(
      res,
      {
        success: true,
        message: "A verification code has been sent to your email.",
        email: result.email,
        expiresIn: result.expiresIn,
      },
      "Password reset OTP sent"
    );
  }

  /**
   * Forgot password - verify OTP (returns resetToken)
   * POST /auth/password/verify-otp
   */
  async verifyPasswordResetOtp(req: Request, res: Response) {
    const validated = VerifyPasswordResetOtpSchema.parse(req.body);
    const result = await authService.verifyPasswordResetOtp(
      validated.email,
      validated.organizationCode,
      validated.otp
    );
    return ResponseHelper.success(
      res,
      {
        success: true,
        resetToken: result.resetToken,
        expiresIn: result.expiresIn,
      },
      "Password reset OTP verified"
    );
  }

  /**
   * Forgot password - set new password (requires resetToken)
   * POST /auth/password/reset
   */
  async resetPassword(req: Request, res: Response) {
    const validated = ResetPasswordSchema.parse(req.body);
    await authService.resetPassword(validated.resetToken, validated.newPassword);
    return ResponseHelper.success(res, { success: true }, "Password reset successfully");
  }

  /**
   * Logout — signs this device out; the user's other devices stay signed in.
   * WHY: Server-side invalidation ensures a stolen refresh token cannot be
   * used after the user logs out, unlike purely stateless JWT logout.
   */
  async logout(req: Request, res: Response) {
    const { userId, sessionId } = getUser(req);
    await authService.logout(userId, sessionId);
    return ResponseHelper.success(
      res,
      null,
      "Logged out successfully. Refresh token has been invalidated."
    );
  }

  /**
   * Refresh token rotation — validates old token against DB, issues new pair,
   * and invalidates the old token. Detects token reuse and signs that device out.
   * Accepts refreshToken in body { refreshToken } or in cookie "refreshToken" (so frontend can POST with credentials and no body).
   */
  async refreshToken(req: Request, res: Response) {
    const fromBody =
      req.body && typeof req.body.refreshToken === "string" ? req.body.refreshToken.trim() : null;
    const fromCookie = getCookie(req, REFRESH_TOKEN_COOKIE_NAME)?.trim() ?? null;
    const raw = fromBody ?? fromCookie ?? "";
    const { refreshToken } = RefreshTokenSchema.parse({ refreshToken: raw || undefined });

    const result = await authService.rotateRefreshToken(refreshToken);

    return ResponseHelper.success(res, { tokens: result.tokens }, "Token refreshed successfully");
  }

  async getCurrentUser(req: Request, res: Response) {
    const payload = getUser(req);
    const [userRow, business, membership] = await Promise.all([
      authService.getUserById(payload.userId),
      authService.getBusinessById(payload.businessId),
      businessRepository.getBusinessUserMembershipByUserId(payload.businessId, payload.userId),
    ]);

    if (!userRow || !business) {
      throw new ApiError(404, "User or business not found");
    }

    const role = getUser(req).role;
    const pages = pagesForCurrentUser(role, req.roleGroupStoredKeys);
    const permissions = pages;

    const response: CurrentUserResponseDto = {
      user: {
        id: userRow.id,
        email: userRow.email,
        firstName: userRow.first_name ?? null,
        lastName: userRow.last_name ?? null,
        role: payload.role,
        roleGroupId: membership?.roleGroupId ?? null,
        roleGroupName: membership?.roleGroupName ?? null,
        pages,
        permissions,
      },
      business: {
        id: business.id,
        name: business.name,
        organizationCode: business.organization_code,
        signatureUrl: business.signature_url ?? null,
        logoUrl: business.logo_url ?? null,
        email: business.email ?? null,
        validityEnd: business.validity_end ? business.validity_end.toISOString() : null,
      },
    };

    return ResponseHelper.success(res, response, "Current user retrieved");
  }
}

export const authController = new AuthController();

import { Request, Response } from "express";
import {
  CurrentUserResponseDto,
  RequestOtpResponseDto,
  VerifySignupOtpResponseDto,
  VerifyLoginOtpResponseDto,
} from "../../dtos/index.js";
import { getUser, getUserId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import {
  RefreshTokenSchema,
  RequestSignupOtpSchema,
  VerifySignupOtpSchema,
  RequestLoginOtpSchema,
  VerifyLoginOtpSchema,
} from "../../utils/validation.js";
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
      validated.businessName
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

    // Extract organizationCode from body or derive it
    const organizationCode = (req.body.organizationCode as string) || "";
    if (!organizationCode) {
      throw new Error("Organization code is required");
    }

    const result = await authService.verifyLoginOtp(
      validated.email,
      validated.otp,
      organizationCode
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
   * Logout — invalidates the user's refresh token in the DB.
   * WHY: Server-side invalidation ensures a stolen refresh token cannot be
   * used after the user logs out, unlike purely stateless JWT logout.
   */
  async logout(req: Request, res: Response) {
    const userId = getUserId(req);
    await authService.logout(userId);
    return ResponseHelper.success(
      res,
      null,
      "Logged out successfully. Refresh token has been invalidated."
    );
  }

  /**
   * Refresh token rotation — validates old token against DB, issues new pair,
   * and invalidates the old token. Detects token reuse and revokes all tokens.
   */
  async refreshToken(req: Request, res: Response) {
    const validated = RefreshTokenSchema.parse(req.body);

    const result = await authService.rotateRefreshToken(validated.refreshToken);

    return ResponseHelper.success(res, { tokens: result.tokens }, "Token refreshed successfully");
  }

  async getCurrentUser(req: Request, res: Response) {
    const user = getUser(req);
    const business = await authService.getBusinessById(user.businessId);
    const response: CurrentUserResponseDto = {
      userId: user.userId,
      email: user.email,
      organizationCode: business?.organization_code || "",
      role: user.role,
    };

    return ResponseHelper.success(res, response, "Current user retrieved");
  }
}

export const authController = new AuthController();

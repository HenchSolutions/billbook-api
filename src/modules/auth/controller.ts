import { Request, Response } from "express";
import { AuthResponseDto, CurrentUserResponseDto } from "../../dtos/index.js";
import { getUser, getUserId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { LoginSchema, RefreshTokenSchema, SignupSchema } from "../../utils/validation.js";
import { authService } from "./service.js";

export class AuthController {
  async signup(req: Request, res: Response) {
    const validated = SignupSchema.parse(req.body);

    const result = await authService.signup(
      validated.email,
      validated.password,
      validated.firstName,
      validated.lastName,
      validated.businessName
    );

    const response: AuthResponseDto = {
      user: result.user,
      business: result.business,
      tokens: result.tokens,
    };

    return ResponseHelper.created(res, response, "User registered successfully");
  }

  async login(req: Request, res: Response) {
    const validated = LoginSchema.parse(req.body);

    const result = await authService.login(validated.email, validated.password);

    const response: AuthResponseDto = {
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
    const response: CurrentUserResponseDto = {
      userId: user.userId,
      email: user.email,
      businessId: user.businessId,
      role: user.role,
    };

    return ResponseHelper.success(res, response, "Current user retrieved");
  }
}

export const authController = new AuthController();

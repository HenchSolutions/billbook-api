import { Request, Response } from "express";
import { AuthResponseDto, CurrentUserResponseDto } from "../../dtos";
import { createTokenPair, verifyRefreshToken } from "../../utils/jwt";
import { getUser } from "../../utils/request.helpers";
import { ResponseHelper } from "../../utils/response.helper";
import { LoginSchema, RefreshTokenSchema, SignupSchema } from "../../utils/validation";
import { authService } from "./service";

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

  async logout(_req: Request, res: Response) {
    // Stateless JWT — client must discard tokens.
    // For full server-side invalidation, a token blacklist table + migration is required.
    return ResponseHelper.success(
      res,
      null,
      "Logged out successfully. Please discard your tokens."
    );
  }

  async refreshToken(req: Request, res: Response) {
    const validated = RefreshTokenSchema.parse(req.body);

    const payload = verifyRefreshToken(validated.refreshToken);
    const newTokens = createTokenPair(payload);

    return ResponseHelper.success(res, { tokens: newTokens }, "Token refreshed successfully");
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

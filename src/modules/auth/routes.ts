import { Router } from "express";
import { config } from "../../config.js";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { authController } from "./controller.js";

const router = Router();

// Rate limit for auth endpoints (stricter in production: 50/15min; dev: 200/15min)
const authRateLimit = rateLimit(15 * 60 * 1000, config.isDev ? 200 : 50);

// ========== SIGNUP ENDPOINTS ==========

/**
 * POST /auth/signup/request-otp
 * Request OTP for signup
 * @body { email, password, firstName?, lastName?, businessName }
 * @returns { success, message, email, expiresIn }
 */
router.post(
  "/signup/request-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.requestSignupOtp(req, res))
);

/**
 * POST /auth/signup/verify-otp
 * Verify OTP and complete signup
 * @body { email, otp, password, firstName?, lastName?, businessName }
 * @returns { success, message, user, business, tokens }
 */
router.post(
  "/signup/verify-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.verifySignupOtp(req, res))
);

// ========== LOGIN ENDPOINTS ==========

/**
 * POST /auth/login/request-otp
 * Request OTP for login
 * @body { email, organizationCode }
 * @returns { success, message, email, expiresIn }
 */
router.post(
  "/login/request-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.requestLoginOtp(req, res))
);

/**
 * POST /auth/login/verify-otp
 * Verify OTP and complete login
 * @body { email, otp, organizationCode }
 * @returns { success, message, user, business, tokens }
 */
router.post(
  "/login/verify-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.verifyLoginOtp(req, res))
);

/**
 * POST /auth/admin/login
 * Password-only login for the reserved admin organization (see ADMIN_ORGANIZATION_CODE).
 */
router.post(
  "/admin/login",
  authRateLimit,
  asyncHandler((req, res) => authController.adminLogin(req, res))
);

// ========== FORGOT PASSWORD ==========

/**
 * POST /auth/password/request-otp
 * Request OTP for password reset (no user enumeration).
 * @body { email, organizationCode }
 * @returns { success, message, email, expiresIn }
 */
router.post(
  "/password/request-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.requestPasswordResetOtp(req, res))
);

/**
 * POST /auth/password/verify-otp
 * Verify OTP for password reset.
 * @body { email, organizationCode, otp }
 * @returns { resetToken, expiresIn }
 */
router.post(
  "/password/verify-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.verifyPasswordResetOtp(req, res))
);

/**
 * POST /auth/password/reset
 * Set new password using resetToken (no auto-login).
 * @body { resetToken, newPassword }
 */
router.post(
  "/password/reset",
  authRateLimit,
  asyncHandler((req, res) => authController.resetPassword(req, res))
);

/**
 * POST /auth/refresh-token
 * @body { refreshToken }
 * @returns { tokens }
 */
router.post(
  "/refresh-token",
  asyncHandler((req, res) => authController.refreshToken(req, res))
);

/**
 * POST /auth/logout
 * Client should discard tokens after calling this endpoint.
 * @returns { message }
 */
router.post(
  "/logout",
  authenticateUser,
  asyncHandler((req, res) => authController.logout(req, res))
);

/**
 * GET /auth/me
 * @returns { user: { id, email, firstName, lastName, role }, business: { id, name, organizationCode, signatureUrl, logoUrl, email } }
 */
router.get(
  "/me",
  authenticateUser,
  enforceBusinessScope,
  asyncHandler((req, res) => authController.getCurrentUser(req, res))
);

export default router;

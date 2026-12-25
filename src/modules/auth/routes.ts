import { Router } from "express";
import { config } from "../../config.js";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { authController } from "./controller.js";

const router = Router();

const authRateLimit = rateLimit(15 * 60 * 1000, config.isDev ? 200 : 50, { bucket: "auth" });

router.post(
  "/signup/request-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.requestSignupOtp(req, res))
);

router.post(
  "/signup/verify-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.verifySignupOtp(req, res))
);

router.post(
  "/login/request-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.requestLoginOtp(req, res))
);

router.post(
  "/login/verify-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.verifyLoginOtp(req, res))
);

router.post(
  "/admin/login",
  authRateLimit,
  asyncHandler((req, res) => authController.adminLogin(req, res))
);

router.post(
  "/password/request-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.requestPasswordResetOtp(req, res))
);

router.post(
  "/password/verify-otp",
  authRateLimit,
  asyncHandler((req, res) => authController.verifyPasswordResetOtp(req, res))
);

router.post(
  "/password/reset",
  authRateLimit,
  asyncHandler((req, res) => authController.resetPassword(req, res))
);

router.post(
  "/refresh-token",
  asyncHandler((req, res) => authController.refreshToken(req, res))
);

router.post(
  "/logout",
  authenticateUser,
  asyncHandler((req, res) => authController.logout(req, res))
);

router.get(
  "/me",
  authenticateUser,
  enforceBusinessScope,
  asyncHandler((req, res) => authController.getCurrentUser(req, res))
);

export default router;

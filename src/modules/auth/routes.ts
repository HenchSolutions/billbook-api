import { Router } from "express";
import { authenticateUser } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { rateLimit } from "../../middleware/rateLimit.js";
import { authController } from "./controller.js";

const router = Router();

// Stricter rate limit for auth endpoints (10 requests per 15 minutes)
const authRateLimit = rateLimit(15 * 60 * 1000, 10);

/**
 * POST /auth/signup
 * @body { email, password, firstName?, lastName?, businessName }
 * @returns { user, business, tokens }
 */
router.post(
  "/signup",
  authRateLimit,
  asyncHandler((req, res) => authController.signup(req, res))
);

/**
 * POST /auth/login
 * @body { email, password }
 * @returns { user, business, tokens }
 */
router.post(
  "/login",
  authRateLimit,
  asyncHandler((req, res) => authController.login(req, res))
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
 * @returns { userId, email, businessId, role }
 */
router.get(
  "/me",
  authenticateUser,
  asyncHandler((req, res) => authController.getCurrentUser(req, res))
);

export default router;

import { Router } from "express";
import { authenticateUser } from "../../middleware/auth";
import { asyncHandler } from "../../middleware/error";
import { authController } from "./controller";

const router = Router();

/**
 * POST /auth/signup
 * @body { email, password, firstName?, lastName?, businessName }
 * @returns { user, business, tokens }
 */
router.post(
  "/signup",
  asyncHandler((req, res) => authController.signup(req, res))
);

/**
 * POST /auth/login
 * @body { email, password }
 * @returns { user, business, tokens }
 */
router.post(
  "/login",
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

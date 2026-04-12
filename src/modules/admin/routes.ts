import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { adminController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope, authorizeRole("ADMIN"));

/**
 * GET /admin/businesses?limit=&offset=
 * Paginated list of registered businesses (excludes admin org).
 */
router.get(
  "/businesses",
  asyncHandler((req, res) => adminController.listBusinesses(req, res))
);

/**
 * GET /admin/transactions?startDate&endDate&limit&offset&businessId?
 * Cross-tenant `business_transactions` (customer businesses only; excludes admin org).
 */
router.get(
  "/transactions",
  asyncHandler((req, res) => adminController.listPlatformTransactions(req, res))
);

/**
 * PATCH /admin/businesses/:businessId/validity
 * @body { additionalDays, remarks }
 */
router.patch(
  "/businesses/:businessId/validity",
  asyncHandler((req, res) => adminController.extendValidity(req, res))
);

export default router;

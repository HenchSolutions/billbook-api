import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { subscriptionController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope verification
router.use(authenticateUser, enforceBusinessScope);

/**
 * GET /subscriptions/plans
 * @returns { plans: [{ id, name, description, price, currency, invoiceLimit, userLimit, storageLimitGb, isActive }], count }
 */
router.get(
  "/plans",
  asyncHandler((req, res) => subscriptionController.getPlans(req, res))
);

/**
 * GET /subscriptions/current
 * @returns { subscription: { id, businessId, planId, status, startDate, endDate, invoicesThisMonth, usersCount }, plan: { name, invoiceLimit, userLimit } }
 */
router.get(
  "/current",
  asyncHandler((req, res) => subscriptionController.getSubscription(req, res))
);

/**
 * POST /subscriptions
 * @body { planId }
 * @returns { id, businessId, planId, status, startDate, endDate, createdAt }
 */
router.post(
  "/",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => subscriptionController.createSubscription(req, res))
);

export default router;

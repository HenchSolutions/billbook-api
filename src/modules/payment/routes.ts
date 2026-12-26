import { Router } from "express";
import {
  authenticateUser,
  authorizeRole,
  enforceBusinessScope,
  requirePermission,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { idempotencyGuard } from "../../middleware/idempotency.js";
import { outboundPaymentController } from "./controller.js";

const router = Router();
router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/outbound",
  requirePermission("payment.outbound.create"),
  idempotencyGuard(),
  asyncHandler((req, res) => outboundPaymentController.create(req, res))
);
router.get(
  "/outbound",
  requirePermission("payment.outbound.view"),
  asyncHandler((req, res) => outboundPaymentController.list(req, res))
);
router.get(
  "/outbound/:paymentId/pdf",
  requirePermission("payment.outbound.pdf"),
  asyncHandler((req, res) => outboundPaymentController.getPdf(req, res))
);
router.post(
  "/outbound/:paymentId/cancel",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => outboundPaymentController.cancel(req, res))
);

export default router;

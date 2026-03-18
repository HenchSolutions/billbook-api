import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { outboundPaymentController } from "./controller.js";

const router = Router();
router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/outbound",
  asyncHandler((req, res) => outboundPaymentController.create(req, res))
);
router.get(
  "/outbound",
  asyncHandler((req, res) => outboundPaymentController.list(req, res))
);
router.get(
  "/outbound/:paymentId/pdf",
  asyncHandler((req, res) => outboundPaymentController.getPdf(req, res))
);

export default router;

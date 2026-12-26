import { Router } from "express";
import {
  authenticateUser,
  authorizeRole,
  enforceBusinessScope,
  requirePermission,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { idempotencyGuard } from "../../middleware/idempotency.js";
import { receiptController } from "./controller.js";

const router = Router();
router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  requirePermission("receipt.create"),
  idempotencyGuard(),
  asyncHandler((req, res) => receiptController.createReceipt(req, res))
);
router.get(
  "/",
  requirePermission("receipt.view"),
  asyncHandler((req, res) => receiptController.listReceipts(req, res))
);
router.get(
  "/:receiptId/pdf",
  requirePermission("receipt.pdf"),
  asyncHandler((req, res) => receiptController.getReceiptPdf(req, res))
);
router.get(
  "/:receiptId",
  requirePermission("receipt.view"),
  asyncHandler((req, res) => receiptController.getReceipt(req, res))
);
router.put(
  "/:receiptId/allocations",
  requirePermission("receipt.update_allocations"),
  asyncHandler((req, res) => receiptController.setAllocations(req, res))
);
router.post(
  "/:receiptId/cancel",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => receiptController.cancelReceipt(req, res))
);

export default router;

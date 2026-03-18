import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { receiptController } from "./controller.js";

const router = Router();
router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  asyncHandler((req, res) => receiptController.createReceipt(req, res))
);
router.get(
  "/",
  asyncHandler((req, res) => receiptController.listReceipts(req, res))
);
router.get(
  "/:receiptId/pdf",
  asyncHandler((req, res) => receiptController.getReceiptPdf(req, res))
);
router.get(
  "/:receiptId",
  asyncHandler((req, res) => receiptController.getReceipt(req, res))
);
router.put(
  "/:receiptId/allocations",
  asyncHandler((req, res) => receiptController.setAllocations(req, res))
);

export default router;

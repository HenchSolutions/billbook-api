import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { reportingController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.get(
  "/receipt-register",
  asyncHandler((req, res) => reportingController.getReceiptRegister(req, res))
);

router.get(
  "/invoice-register",
  asyncHandler((req, res) => reportingController.getInvoiceRegister(req, res))
);

router.get(
  "/debt-register",
  asyncHandler((req, res) => reportingController.getDebtRegister(req, res))
);

router.get(
  "/payables-register",
  asyncHandler((req, res) => reportingController.getPayablesRegister(req, res))
);

router.get(
  "/receivables-aging",
  asyncHandler((req, res) => reportingController.getReceivablesAging(req, res))
);

router.get(
  "/credit-note-register",
  asyncHandler((req, res) => reportingController.getCreditNoteRegister(req, res))
);

router.get(
  "/payout-register",
  asyncHandler((req, res) => reportingController.getPayoutRegister(req, res))
);

router.get(
  "/dashboard",
  asyncHandler((req, res) => reportingController.getDashboard(req, res))
);

export default router;

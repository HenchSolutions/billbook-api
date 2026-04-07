import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { reportingController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

/** GET /reports/receipt-register?startDate&endDate&limit — receipts table */
router.get(
  "/receipt-register",
  asyncHandler((req, res) => reportingController.getReceiptRegister(req, res))
);

/** GET /reports/invoice-register?startDate&endDate&limit — invoices + parties */
router.get(
  "/invoice-register",
  asyncHandler((req, res) => reportingController.getInvoiceRegister(req, res))
);

/** GET /reports/debt-register?limit — party ledger receivables (debtors only) */
router.get(
  "/debt-register",
  asyncHandler((req, res) => reportingController.getDebtRegister(req, res))
);

/** GET /reports/payables-register?limit — party ledger payables (creditors only) */
router.get(
  "/payables-register",
  asyncHandler((req, res) => reportingController.getPayablesRegister(req, res))
);

/** GET /reports/receivables-aging?limit&asOf — open FINAL receivable lines bucketed by days past due anchor */
router.get(
  "/receivables-aging",
  asyncHandler((req, res) => reportingController.getReceivablesAging(req, res))
);

/** GET /reports/credit-note-register?startDate&endDate&limit — credit notes by created_at */
router.get(
  "/credit-note-register",
  asyncHandler((req, res) => reportingController.getCreditNoteRegister(req, res))
);

/** GET /reports/payout-register?startDate&endDate&limit — outbound payments */
router.get(
  "/payout-register",
  asyncHandler((req, res) => reportingController.getPayoutRegister(req, res))
);

/** GET /reports/transaction-register?startDate&endDate&limit — unified `business_transactions` */
router.get(
  "/transaction-register",
  asyncHandler((req, res) => reportingController.getTransactionRegister(req, res))
);

/** GET /reports/dashboard?startDate&endDate — period KPIs + debt snapshot */
router.get(
  "/dashboard",
  asyncHandler((req, res) => reportingController.getDashboard(req, res))
);

export default router;

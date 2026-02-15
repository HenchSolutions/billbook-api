import { Router } from "express";
import { authenticateUser } from "../../middleware/auth";
import { asyncHandler } from "../../middleware/error";
import { taxController } from "./controller";

const router = Router();

// All routes require authentication
router.use(authenticateUser);

/**
 * GET /tax/gst-summary
 * @query { startDate: YYYY-MM-DD, endDate: YYYY-MM-DD }
 * @returns { period, monthlyBreakdown: [{ month, cgst, sgst, igst, totalTax, totalAmount, invoiceCount }], totalCgst, totalSgst, totalIgst }
 */
router.get(
  "/gst-summary",
  asyncHandler((req, res) => taxController.getGSTSummary(req, res))
);

/**
 * GET /tax/itemized-report
 * @query { startDate: YYYY-MM-DD, endDate: YYYY-MM-DD }
 * @returns { invoices: [{ invoiceId, invoiceNumber, invoiceDate, cgstAmount, sgstAmount, igstAmount, totalTax, totalAmount }], count }
 */
router.get(
  "/itemized-report",
  asyncHandler((req, res) => taxController.getItemizedTaxReport(req, res))
);

export default router;

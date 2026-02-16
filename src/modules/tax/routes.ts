import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { taxController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope verification
router.use(authenticateUser, enforceBusinessScope);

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
 * GET /tax/gst/export
 * @query { startDate: YYYY-MM-DD, endDate: YYYY-MM-DD }
 * @returns { format, exportedAt, period, summary, monthlyBreakdown, invoices, invoiceCount }
 * Scoped by business_id.
 */
router.get(
  "/gst/export",
  asyncHandler((req, res) => taxController.exportGSTReport(req, res))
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

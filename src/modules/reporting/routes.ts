import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { reportingController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope verification
router.use(authenticateUser, enforceBusinessScope);

/**
 * GET /reports/sales
 * @query { startDate: YYYY-MM-DD, endDate: YYYY-MM-DD }
 * @returns { period, sales: [{ date, invoiceNumber, partyName, totalAmount, totalTax, paidAmount, outstanding, status }], summary }
 */
router.get(
  "/sales",
  asyncHandler((req, res) => reportingController.getSalesReport(req, res))
);

/**
 * GET /reports/sales/export
 * @query { startDate: YYYY-MM-DD, endDate: YYYY-MM-DD }
 * @returns { format, exportedAt, period, recordCount, data, summary }
 * Scoped by business_id.
 */
router.get(
  "/sales/export",
  asyncHandler((req, res) => reportingController.exportSalesReport(req, res))
);

/**
 * GET /reports/party-outstanding
 * @returns { parties: [{ partyId, partyName, type, totalInvoiced, totalPaid, outstanding }], summary }
 */
router.get(
  "/party-outstanding",
  asyncHandler((req, res) => reportingController.getPartyOutstandingReport(req, res))
);

/**
 * GET /reports/product-sales
 * @query { startDate: YYYY-MM-DD, endDate: YYYY-MM-DD }
 * @returns { period, products: [{ productId, productName, unit, totalQuantity, totalAmount, avgPrice }], summary }
 */
router.get(
  "/product-sales",
  asyncHandler((req, res) => reportingController.getProductSalesReport(req, res))
);

export default router;

import { Router } from "express";
import { authenticateUser } from "../../middleware/auth";
import { asyncHandler } from "../../middleware/error";
import { reportingController } from "./controller";

const router = Router();

// All routes require authentication
router.use(authenticateUser);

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

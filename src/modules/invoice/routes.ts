import { Router } from "express";
import { authenticateUser, authorizeRole } from "../../middleware/auth";
import { asyncHandler } from "../../middleware/error";
import { invoiceController } from "./controller";

const router = Router();

// All routes require authentication
router.use(authenticateUser);

/**
 * POST /invoices
 * @body { partyId, invoiceDate, dueDate?, items: [{ productId, quantity, unitPrice, discountPercent? }], discountAmount?, discountPercent?, notes? }
 * @returns { id, invoiceNumber, status, partyId, invoiceDate, items, totalAmount, cgstAmount, sgstAmount, igstAmount, createdAt }
 */
router.post(
  "/",
  asyncHandler((req, res) => invoiceController.createInvoice(req, res))
);

/**
 * GET /invoices
 * @query { page?, pageSize?, status?, startDate?, endDate? }
 * @returns { invoices: [], page, pageSize, count }
 */
router.get(
  "/",
  asyncHandler((req, res) => invoiceController.listInvoices(req, res))
);

/**
 * GET /invoices/:invoiceId
 * @returns { id, invoiceNumber, status, party, items, payments, totalAmount, paidAmount, createdAt }
 */
router.get(
  "/:invoiceId",
  asyncHandler((req, res) => invoiceController.getInvoice(req, res))
);

/**
 * PUT /invoices/:invoiceId
 * @body { partyId?, invoiceDate?, dueDate?, notes?, discountAmount?, discountPercent? }
 * @returns { ...updated invoice }
 * Only DRAFT invoices can be updated
 */
router.put(
  "/:invoiceId",
  asyncHandler((req, res) => invoiceController.updateInvoice(req, res))
);

/**
 * POST /invoices/:invoiceId/finalize
 * OWNER only
 * @returns { ...invoice with status: FINAL }
 */
router.post(
  "/:invoiceId/finalize",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => invoiceController.finalizeInvoice(req, res))
);

/**
 * POST /invoices/:invoiceId/payments
 * @body { amount, paymentMethod, referenceNumber?, notes? }
 * @returns { id, amount, paymentMethod, createdAt }
 */
router.post(
  "/:invoiceId/payments",
  asyncHandler((req, res) => invoiceController.recordPayment(req, res))
);

/**
 * DELETE /invoices/:invoiceId
 * OWNER only
 * @returns { id, status: CANCELLED/DELETED }
 */
router.delete(
  "/:invoiceId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => invoiceController.cancelInvoice(req, res))
);

export default router;

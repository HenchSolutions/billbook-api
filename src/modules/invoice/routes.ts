import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { idempotencyGuard, requireIdempotencyKey } from "../../middleware/idempotency.js";
import { invoiceController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope verification
router.use(authenticateUser, enforceBusinessScope);

/**
 * POST /invoices
 * @body { partyId, invoiceDate, dueDate?, items: [{ productId, quantity, unitPrice, discountPercent? }], discountAmount?, discountPercent?, notes? }
 * @returns { id, invoiceNumber, status, partyId, invoiceDate, items, totalAmount, cgstAmount, sgstAmount, igstAmount, createdAt }
 */
router.post(
  "/",
  idempotencyGuard(),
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
 * OWNER only. Requires Idempotency-Key header.
 * WHY: Finalization deducts stock and is non-reversible; idempotency key
 * prevents duplicate stock deductions on network retries.
 * @returns { ...invoice with status: FINAL }
 */
router.post(
  "/:invoiceId/finalize",
  authorizeRole("OWNER"),
  requireIdempotencyKey(),
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.finalizeInvoice(req, res))
);

/**
 * POST /invoices/:invoiceId/payments
 * @body { amount, paymentMethod, referenceNumber?, notes? }
 * @returns { id, amount, paymentMethod, createdAt }
 */
router.post(
  "/:invoiceId/payments",
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.recordPayment(req, res))
);

/**
 * POST /invoices/:invoiceId/mark-sent
 * @body { channel?, metadata? }
 * Idempotent per day per invoice.
 */
router.post(
  "/:invoiceId/mark-sent",
  asyncHandler((req, res) => invoiceController.markInvoiceSent(req, res))
);

/**
 * POST /invoices/:invoiceId/mark-reminder
 * @body { channel?, metadata? }
 * Idempotent per day per invoice.
 */
router.post(
  "/:invoiceId/mark-reminder",
  asyncHandler((req, res) => invoiceController.markInvoiceReminder(req, res))
);

/**
 * GET /invoices/:invoiceId/communications
 * Returns the latest communication markers + whether they're marked today.
 */
router.get(
  "/:invoiceId/communications",
  asyncHandler((req, res) => invoiceController.getInvoiceCommunications(req, res))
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

/**
 * GET /invoices/:invoiceId/pdf
 * Returns signed URL or PDF metadata for the invoice.
 * Scoped by business_id.
 * @returns { invoiceId, invoiceNumber, downloadUrl, format }
 */
router.get(
  "/:invoiceId/pdf",
  asyncHandler((req, res) => invoiceController.getInvoicePDF(req, res))
);

export default router;

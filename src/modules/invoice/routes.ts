import { Router } from "express";
import {
  authenticateUser,
  enforceBusinessScope,
  requirePermission,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { idempotencyGuard, requireIdempotencyKey } from "../../middleware/idempotency.js";
import { invoiceController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  requirePermission("invoice.create"),
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.createInvoice(req, res))
);

router.get(
  "/",
  requirePermission("invoice.view"),
  asyncHandler((req, res) => invoiceController.listInvoices(req, res))
);

/** Must be registered before /:invoiceId so "next" is not parsed as an id. */
router.get(
  "/next-number",
  requirePermission("invoice.view"),
  asyncHandler((req, res) => invoiceController.getNextInvoiceNumber(req, res))
);
router.get(
  "/next",
  requirePermission("invoice.view"),
  asyncHandler((req, res) => invoiceController.getNextInvoiceNumber(req, res))
);

router.get(
  "/:invoiceId",
  requirePermission("invoice.view"),
  asyncHandler((req, res) => invoiceController.getInvoice(req, res))
);

router.put(
  "/:invoiceId",
  requirePermission("invoice.update"),
  asyncHandler((req, res) => invoiceController.updateInvoice(req, res))
);

router.post(
  "/:invoiceId/finalize",
  requirePermission("invoice.finalize"),
  requireIdempotencyKey(),
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.finalizeInvoice(req, res))
);

router.post(
  "/:invoiceId/payments",
  requirePermission("invoice.payment.record"),
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.recordPayment(req, res))
);

router.post(
  "/:invoiceId/supplier-payments",
  requirePermission("invoice.payment.record"),
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.recordSupplierPayment(req, res))
);

router.post(
  "/:invoiceId/mark-sent",
  requirePermission("invoice.communication"),
  asyncHandler((req, res) => invoiceController.markInvoiceSent(req, res))
);

router.post(
  "/:invoiceId/mark-reminder",
  requirePermission("invoice.communication"),
  asyncHandler((req, res) => invoiceController.markInvoiceReminder(req, res))
);

router.get(
  "/:invoiceId/communications",
  requirePermission("invoice.view"),
  asyncHandler((req, res) => invoiceController.getInvoiceCommunications(req, res))
);

router.delete(
  "/:invoiceId",
  requirePermission("invoice.cancel"),
  asyncHandler((req, res) => invoiceController.cancelInvoice(req, res))
);

router.get(
  "/:invoiceId/pdf",
  requirePermission("invoice.pdf"),
  asyncHandler((req, res) => invoiceController.getInvoicePDF(req, res))
);

export default router;

import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { idempotencyGuard, requireIdempotencyKey } from "../../middleware/idempotency.js";
import { invoiceController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.createInvoice(req, res))
);

router.get(
  "/",
  asyncHandler((req, res) => invoiceController.listInvoices(req, res))
);

/** Must be registered before /:invoiceId so "next" is not parsed as an id. */
router.get(
  "/next-number",
  asyncHandler((req, res) => invoiceController.getNextInvoiceNumber(req, res))
);
router.get(
  "/next",
  asyncHandler((req, res) => invoiceController.getNextInvoiceNumber(req, res))
);

router.get(
  "/:invoiceId",
  asyncHandler((req, res) => invoiceController.getInvoice(req, res))
);

router.put(
  "/:invoiceId",
  asyncHandler((req, res) => invoiceController.updateInvoice(req, res))
);

router.post(
  "/:invoiceId/finalize",
  authorizeRole("OWNER"),
  requireIdempotencyKey(),
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.finalizeInvoice(req, res))
);

router.post(
  "/:invoiceId/payments",
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.recordPayment(req, res))
);

router.post(
  "/:invoiceId/supplier-payments",
  idempotencyGuard(),
  asyncHandler((req, res) => invoiceController.recordSupplierPayment(req, res))
);

router.post(
  "/:invoiceId/mark-sent",
  asyncHandler((req, res) => invoiceController.markInvoiceSent(req, res))
);

router.post(
  "/:invoiceId/mark-reminder",
  asyncHandler((req, res) => invoiceController.markInvoiceReminder(req, res))
);

router.get(
  "/:invoiceId/communications",
  asyncHandler((req, res) => invoiceController.getInvoiceCommunications(req, res))
);

router.delete(
  "/:invoiceId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => invoiceController.cancelInvoice(req, res))
);

router.get(
  "/:invoiceId/pdf",
  asyncHandler((req, res) => invoiceController.getInvoicePDF(req, res))
);

export default router;

import { Router } from "express";
import alertRoutes from "./modules/alerts/routes.js";
import auditRoutes from "./modules/audit/routes.js";
import authRoutes from "./modules/auth/routes.js";
import businessRoutes from "./modules/business/routes.js";
import creditNoteRoutes from "./modules/creditnotes/routes.js";
import inventoryRoutes from "./modules/inventory/routes.js";
import invoiceRoutes from "./modules/invoice/routes.js";
import partyRoutes from "./modules/parties/routes.js";
import paymentRoutes from "./modules/payment/routes.js";
import receiptRoutes from "./modules/receipt/routes.js";
import reportingRoutes from "./modules/reporting/routes.js";
import subscriptionRoutes from "./modules/subscription/routes.js";
import taxRoutes from "./modules/tax/routes.js";
import { ResponseHelper } from "./utils/response.helper.js";

const router = Router();

/** Liveness probe; same JSON shape as documented in OpenAPI `/api/health`. */
router.get("/health", (_req, res) => {
  return ResponseHelper.success(res, { status: "ok", timestamp: new Date().toISOString() }, "OK");
});

// API routes
router.use("/auth", authRoutes);
router.use("/alerts", alertRoutes);
router.use("/business", businessRoutes);
router.use("/invoices", invoiceRoutes);
router.use("/items", inventoryRoutes);
router.use("/parties", partyRoutes);
router.use("/receipts", receiptRoutes);
router.use("/payments", paymentRoutes);
router.use("/tax", taxRoutes);
router.use("/reports", reportingRoutes);
router.use("/subscriptions", subscriptionRoutes);
router.use("/credit-notes", creditNoteRoutes);
router.use("/audit", auditRoutes);

// 404 handler
router.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    error: "Route not found",
    requestId: req.requestId,
  });
});

export default router;

import { Router } from "express";
import auditRoutes from "./modules/audit/routes";
import authRoutes from "./modules/auth/routes";
import businessRoutes from "./modules/business/routes";
import creditNoteRoutes from "./modules/creditnotes/routes";
import inventoryRoutes from "./modules/inventory/routes";
import invoiceRoutes from "./modules/invoice/routes";
import partyRoutes from "./modules/parties/routes";
import reportingRoutes from "./modules/reporting/routes";
import subscriptionRoutes from "./modules/subscription/routes";
import taxRoutes from "./modules/tax/routes";

const router = Router();

// Health check endpoint
router.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// API routes
router.use("/auth", authRoutes);
router.use("/business", businessRoutes);
router.use("/invoices", invoiceRoutes);
router.use("/products", inventoryRoutes);
router.use("/parties", partyRoutes);
router.use("/tax", taxRoutes);
router.use("/reports", reportingRoutes);
router.use("/subscriptions", subscriptionRoutes);
router.use("/credit-notes", creditNoteRoutes);
router.use("/audit", auditRoutes);

// 404 handler
router.use("*", (_req, res) => {
  res.status(404).json({
    success: false,
    error: "Route not found",
  });
});

export default router;

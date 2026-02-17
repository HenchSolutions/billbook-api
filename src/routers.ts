import { Router } from "express";
import auditRoutes from "./modules/audit/routes.js";
import authRoutes from "./modules/auth/routes.js";
import businessRoutes from "./modules/business/routes.js";
import creditNoteRoutes from "./modules/creditnotes/routes.js";
import inventoryRoutes from "./modules/inventory/routes.js";
import invoiceRoutes from "./modules/invoice/routes.js";
import partyRoutes from "./modules/parties/routes.js";
import reportingRoutes from "./modules/reporting/routes.js";
import subscriptionRoutes from "./modules/subscription/routes.js";
import taxRoutes from "./modules/tax/routes.js";

const router = Router();

// Root endpoint (health check)
router.get("/", (_req, res) => {
  res.json({
    name: "BillBook API",
    version: "1.0.0",
    status: "ok",
    docs: "/api/docs",
    timestamp: new Date().toISOString(),
  });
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

import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { inventoryController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope verification
router.use(authenticateUser, enforceBusinessScope);

/**
 * POST /products
 * @body { name, type: STOCK|SERVICE, hsnCode?, sacCode?, unit?, description?, sellingPrice?, purchasePrice?, cgstRate?, sgstRate?, igstRate? }
 * @returns { id, businessId, name, type, unit, sellingPrice, cgstRate, sgstRate, igstRate, createdAt }
 */
router.post(
  "/",
  asyncHandler((req, res) => inventoryController.createProduct(req, res))
);

/**
 * GET /products
 * @returns { products: [], count }
 */
router.get(
  "/",
  asyncHandler((req, res) => inventoryController.listProducts(req, res))
);

/**
 * GET /products/stock/report
 * @returns { stock: [{ id, name, type, unit, quantity }], count }
 */
router.get(
  "/stock/report",
  asyncHandler((req, res) => inventoryController.getStockReport(req, res))
);

/**
 * GET /products/:productId
 * @returns { id, name, type, unit, sellingPrice, currentStock, cgstRate, sgstRate, igstRate, createdAt }
 */
router.get(
  "/:productId",
  asyncHandler((req, res) => inventoryController.getProduct(req, res))
);

/**
 * PUT /products/:productId
 * @body { name?, type?, hsnCode?, sacCode?, unit?, description?, sellingPrice?, purchasePrice?, cgstRate?, sgstRate?, igstRate? }
 * @returns { ...updated product }
 */
router.put(
  "/:productId",
  asyncHandler((req, res) => inventoryController.updateProduct(req, res))
);

/**
 * DELETE /products/:productId
 * @returns { id, isDeleted: true }
 */
router.delete(
  "/:productId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.deleteProduct(req, res))
);

/**
 * POST /products/:productId/adjust-stock
 * OWNER only — stock adjustments are financially sensitive operations.
 * @body { quantity: string (can be negative), reason? }
 * @returns { movementId, quantity, movementType: ADJUSTMENT, createdAt }
 */
router.post(
  "/:productId/adjust-stock",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.adjustStock(req, res))
);

/**
 * GET /products/:productId/ledger
 * @returns { ledger: [{ id, movementType, quantity, referenceId, createdAt }], count }
 */
router.get(
  "/:productId/ledger",
  asyncHandler((req, res) => inventoryController.getStockLedger(req, res))
);

export default router;

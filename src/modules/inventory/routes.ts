import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { inventoryController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

/** POST /items — create item (no stock-related fields) */
router.post(
  "/",
  asyncHandler((req, res) => inventoryController.createItem(req, res))
);

/** GET /items */
router.get(
  "/",
  asyncHandler((req, res) => inventoryController.listItems(req, res))
);

/** GET /items/stock — list stock with search, category filter, pagination; summary: stockValue (totalItems, totalQuantity, totalAmount, totalPurchasedValue), lowStock (totalItems, totalQuantity) */
router.get(
  "/stock",
  asyncHandler((req, res) => inventoryController.getStockList(req, res))
);

// Units (before /:itemId) — predefined + business custom; for item unit dropdown
router.get(
  "/units",
  asyncHandler((req, res) => inventoryController.listUnits(req, res))
);
router.post(
  "/units",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.createUnit(req, res))
);
router.put(
  "/units/:unitId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.updateUnit(req, res))
);
router.delete(
  "/units/:unitId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.deleteUnit(req, res))
);

// Categories (before /:itemId)
router.post(
  "/categories",
  asyncHandler((req, res) => inventoryController.createCategory(req, res))
);
router.get(
  "/categories",
  asyncHandler((req, res) => inventoryController.listCategories(req, res))
);
router.get(
  "/categories/:categoryId",
  asyncHandler((req, res) => inventoryController.getCategory(req, res))
);
router.put(
  "/categories/:categoryId",
  asyncHandler((req, res) => inventoryController.updateCategory(req, res))
);
router.delete(
  "/categories/:categoryId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.deleteCategory(req, res))
);

// Stock entries (before /:itemId)
router.post(
  "/stock-entries",
  asyncHandler((req, res) => inventoryController.createStockEntry(req, res))
);
router.get(
  "/stock-entries",
  asyncHandler((req, res) => inventoryController.listStockEntries(req, res))
);
router.get(
  "/stock-entries/:entryId",
  asyncHandler((req, res) => inventoryController.getStockEntry(req, res))
);
router.put(
  "/stock-entries/:entryId",
  asyncHandler((req, res) => inventoryController.updateStockEntry(req, res))
);

/** GET /items/:itemId */
router.get(
  "/:itemId",
  asyncHandler((req, res) => inventoryController.getItem(req, res))
);

/** PUT /items/:itemId */
router.put(
  "/:itemId",
  asyncHandler((req, res) => inventoryController.updateItem(req, res))
);

/** DELETE /items/:itemId — OWNER only */
router.delete(
  "/:itemId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.deleteItem(req, res))
);

/** POST /items/:itemId/adjust-stock — OWNER only. Body: { quantity, reason, stockEntryId } */
router.post(
  "/:itemId/adjust-stock",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.adjustStock(req, res))
);

/** GET /items/:itemId/ledger */
router.get(
  "/:itemId/ledger",
  asyncHandler((req, res) => inventoryController.getStockLedger(req, res))
);

/** GET /items/:itemId/stock-entries */
router.get(
  "/:itemId/stock-entries",
  asyncHandler((req, res) => inventoryController.listStockEntriesByItem(req, res))
);

export default router;

import { Router } from "express";
import {
  authenticateUser,
  enforceBusinessScope,
  requireAnyPermission,
  requirePermission,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { inventoryController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  requirePermission("item.create"),
  asyncHandler((req, res) => inventoryController.createItem(req, res))
);

router.get(
  "/",
  requirePermission("item.view"),
  asyncHandler((req, res) => inventoryController.listItems(req, res))
);

router.get(
  "/stock",
  requireAnyPermission("item.stock.summary.view", "item.stock.view"),
  asyncHandler((req, res) => inventoryController.getStockList(req, res))
);

// Static paths must be registered before `/:itemId`.
router.get(
  "/units",
  requirePermission("item.view"),
  asyncHandler((req, res) => inventoryController.listUnits(req, res))
);
router.post(
  "/units",
  requirePermission("item.unit.manage"),
  asyncHandler((req, res) => inventoryController.createUnit(req, res))
);
router.put(
  "/units/:unitId",
  requirePermission("item.unit.manage"),
  asyncHandler((req, res) => inventoryController.updateUnit(req, res))
);
router.delete(
  "/units/:unitId",
  requirePermission("item.unit.manage"),
  asyncHandler((req, res) => inventoryController.deleteUnit(req, res))
);

router.post(
  "/categories",
  requirePermission("item.category.create"),
  asyncHandler((req, res) => inventoryController.createCategory(req, res))
);
router.get(
  "/categories",
  requirePermission("item.category.view"),
  asyncHandler((req, res) => inventoryController.listCategories(req, res))
);
router.get(
  "/categories/:categoryId",
  requirePermission("item.category.view"),
  asyncHandler((req, res) => inventoryController.getCategory(req, res))
);
router.put(
  "/categories/:categoryId",
  requirePermission("item.category.update"),
  asyncHandler((req, res) => inventoryController.updateCategory(req, res))
);
router.delete(
  "/categories/:categoryId",
  requirePermission("item.category.delete"),
  asyncHandler((req, res) => inventoryController.deleteCategory(req, res))
);

router.post(
  "/stock-entries",
  requirePermission("item.stock.manage"),
  asyncHandler((req, res) => inventoryController.createStockEntry(req, res))
);
router.get(
  "/stock-entries",
  requirePermission("item.stock.view"),
  asyncHandler((req, res) => inventoryController.listStockEntries(req, res))
);
router.get(
  "/stock-entries/:entryId",
  requirePermission("item.stock.view"),
  asyncHandler((req, res) => inventoryController.getStockEntry(req, res))
);
router.put(
  "/stock-entries/:entryId",
  requirePermission("item.stock.manage"),
  asyncHandler((req, res) => inventoryController.updateStockEntry(req, res))
);

router.get(
  "/:itemId",
  requirePermission("item.view"),
  asyncHandler((req, res) => inventoryController.getItem(req, res))
);

router.put(
  "/:itemId",
  requirePermission("item.update"),
  asyncHandler((req, res) => inventoryController.updateItem(req, res))
);

router.delete(
  "/:itemId",
  requirePermission("item.delete"),
  asyncHandler((req, res) => inventoryController.deleteItem(req, res))
);

router.post(
  "/:itemId/adjust-stock",
  requirePermission("item.adjust_stock"),
  asyncHandler((req, res) => inventoryController.adjustStock(req, res))
);

router.get(
  "/:itemId/ledger",
  requireAnyPermission("item.stock.ledger.view", "item.stock.view"),
  asyncHandler((req, res) => inventoryController.getStockLedger(req, res))
);

router.get(
  "/:itemId/stock-entries",
  requireAnyPermission("item.stock.ledger.view", "item.stock.view"),
  asyncHandler((req, res) => inventoryController.listStockEntriesByItem(req, res))
);

export default router;

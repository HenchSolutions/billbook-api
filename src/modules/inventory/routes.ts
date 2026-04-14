import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { inventoryController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  asyncHandler((req, res) => inventoryController.createItem(req, res))
);

router.get(
  "/",
  asyncHandler((req, res) => inventoryController.listItems(req, res))
);

router.get(
  "/stock",
  asyncHandler((req, res) => inventoryController.getStockList(req, res))
);

// Static paths must be registered before `/:itemId`.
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

router.get(
  "/:itemId",
  asyncHandler((req, res) => inventoryController.getItem(req, res))
);

router.put(
  "/:itemId",
  asyncHandler((req, res) => inventoryController.updateItem(req, res))
);

router.delete(
  "/:itemId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.deleteItem(req, res))
);

router.post(
  "/:itemId/adjust-stock",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => inventoryController.adjustStock(req, res))
);

router.get(
  "/:itemId/ledger",
  asyncHandler((req, res) => inventoryController.getStockLedger(req, res))
);

router.get(
  "/:itemId/stock-entries",
  asyncHandler((req, res) => inventoryController.listStockEntriesByItem(req, res))
);

export default router;

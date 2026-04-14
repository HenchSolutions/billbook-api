import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { adminController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope, authorizeRole("ADMIN"));

router.get(
  "/businesses",
  asyncHandler((req, res) => adminController.listBusinesses(req, res))
);

router.get(
  "/transactions",
  asyncHandler((req, res) => adminController.listPlatformTransactions(req, res))
);

router.patch(
  "/businesses/:businessId/validity",
  asyncHandler((req, res) => adminController.extendValidity(req, res))
);

export default router;

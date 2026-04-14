import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { alertController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.get(
  "/",
  asyncHandler((req, res) => alertController.listAlerts(req, res))
);

router.patch(
  "/:alertId/read",
  asyncHandler((req, res) => alertController.markAsRead(req, res))
);

export default router;

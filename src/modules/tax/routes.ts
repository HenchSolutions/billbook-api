import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { taxController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.get(
  "/gst-summary",
  asyncHandler((req, res) => taxController.getGSTSummary(req, res))
);

router.get(
  "/gst/export",
  asyncHandler((req, res) => taxController.exportGSTReport(req, res))
);

router.get(
  "/itemized-report",
  asyncHandler((req, res) => taxController.getItemizedTaxReport(req, res))
);

export default router;

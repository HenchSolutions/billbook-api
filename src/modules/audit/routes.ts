import { Router } from "express";
import {
  authenticateUser,
  enforceBusinessScope,
  requirePermission,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { auditController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope, requirePermission("audit.view"));

router.get(
  "/",
  asyncHandler((req, res) => auditController.getAuditLogs(req, res))
);

router.get(
  "/users",
  asyncHandler((req, res) => auditController.getAuditUsers(req, res))
);

router.get(
  "/by-action",
  asyncHandler((req, res) => auditController.getAuditLogsByAction(req, res))
);

router.get(
  "/:resourceType/:resourceId",
  asyncHandler((req, res) => auditController.getAuditLogsByResource(req, res))
);

export default router;

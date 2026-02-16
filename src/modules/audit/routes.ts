import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { auditController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope + OWNER only
router.use(authenticateUser, enforceBusinessScope, authorizeRole("OWNER"));

/**
 * GET /audit
 * @query { page?, pageSize? }
 * @returns { logs: [{ id, action, resourceType, resourceId, changes, createdAt }], page, pageSize, count }
 */
router.get(
  "/",
  asyncHandler((req, res) => auditController.getAuditLogs(req, res))
);

/**
 * GET /audit/by-action
 * @query { action }
 * @returns { logs: [{ id, action, resourceType, resourceId, changes, createdAt }], count }
 */
router.get(
  "/by-action",
  asyncHandler((req, res) => auditController.getAuditLogsByAction(req, res))
);

/**
 * GET /audit/:resourceType/:resourceId
 * @returns { logs: [{ id, action, resourceType, resourceId, changes, createdAt }], count }
 */
router.get(
  "/:resourceType/:resourceId",
  asyncHandler((req, res) => auditController.getAuditLogsByResource(req, res))
);

export default router;

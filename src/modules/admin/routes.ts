import { Router } from "express";
import multer from "multer";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { adminController } from "./controller.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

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

router.get(
  "/invoice-templates",
  asyncHandler((req, res) => adminController.listInvoiceTemplates(req, res))
);

router.post(
  "/invoice-templates/upload",
  upload.single("templateFile"),
  asyncHandler((req, res) => adminController.uploadInvoiceTemplate(req, res))
);

router.post(
  "/invoice-templates/:templateId/publish",
  asyncHandler((req, res) => adminController.publishInvoiceTemplate(req, res))
);

router.post(
  "/invoice-templates/:templateId/reoptimize",
  asyncHandler((req, res) => adminController.reoptimizeInvoiceTemplate(req, res))
);

router.post(
  "/invoice-templates/assign",
  asyncHandler((req, res) => adminController.assignInvoiceTemplate(req, res))
);

router.get(
  "/invoice-templates/:templateId/versions/:versionId/preview",
  asyncHandler((req, res) => adminController.getInvoiceTemplatePreview(req, res))
);

router.delete(
  "/invoice-templates/:templateId",
  asyncHandler((req, res) => adminController.deleteInvoiceTemplate(req, res))
);

router.get(
  "/invoice-templates/:templateId/versions/:versionId/compare",
  asyncHandler((req, res) => adminController.getInvoiceTemplateCompare(req, res))
);

router.delete(
  "/invoice-templates/:templateId/assignments",
  asyncHandler((req, res) => adminController.unassignInvoiceTemplate(req, res))
);

export default router;

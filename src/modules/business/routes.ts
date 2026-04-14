import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { businessController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.get(
  "/profile",
  asyncHandler((req, res) => businessController.getProfile(req, res))
);

router.put(
  "/profile",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.updateProfile(req, res))
);

router.get(
  "/settings",
  asyncHandler((req, res) => businessController.getSettings(req, res))
);

router.put(
  "/settings",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.updateSettings(req, res))
);

router.get(
  "/business-types",
  asyncHandler((req, res) => businessController.listBusinessTypes(req, res))
);
router.post(
  "/business-types",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.createBusinessType(req, res))
);
router.put(
  "/business-types/:businessTypeId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.updateBusinessType(req, res))
);
router.delete(
  "/business-types/:businessTypeId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.deleteBusinessType(req, res))
);

router.get(
  "/industry-types",
  asyncHandler((req, res) => businessController.listIndustryTypes(req, res))
);
router.post(
  "/industry-types",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.createIndustryType(req, res))
);
router.put(
  "/industry-types/:industryTypeId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.updateIndustryType(req, res))
);
router.delete(
  "/industry-types/:industryTypeId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.deleteIndustryType(req, res))
);

router.get(
  "/users",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.getUsers(req, res))
);

router.post(
  "/users",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.createStaff(req, res))
);

router.patch(
  "/users/:businessUserId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.updateStaffMembership(req, res))
);

router.get(
  "/dashboard",
  asyncHandler((req, res) => businessController.getDashboard(req, res))
);

export default router;

import { Router } from "express";
import {
  authenticateUser,
  enforceBusinessScope,
  requireAnyPermission,
  requirePermission,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { roleGroupController } from "../role-groups/controller.js";
import { businessController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.get(
  "/permissions/catalog",
  requireAnyPermission("business.role_groups.view", "business.role_groups.manage"),
  asyncHandler((req, res) => roleGroupController.getCatalog(req, res))
);

router.get(
  "/role-groups",
  requireAnyPermission("business.role_groups.view", "business.role_groups.manage"),
  asyncHandler((req, res) => roleGroupController.listGroups(req, res))
);

router.get(
  "/role-groups/:roleGroupId",
  requireAnyPermission("business.role_groups.view", "business.role_groups.manage"),
  asyncHandler((req, res) => roleGroupController.getGroup(req, res))
);

router.post(
  "/role-groups",
  requirePermission("business.role_groups.manage"),
  asyncHandler((req, res) => roleGroupController.createGroup(req, res))
);

router.put(
  "/role-groups/:roleGroupId",
  requirePermission("business.role_groups.manage"),
  asyncHandler((req, res) => roleGroupController.updateGroup(req, res))
);

router.delete(
  "/role-groups/:roleGroupId",
  requirePermission("business.role_groups.manage"),
  asyncHandler((req, res) => roleGroupController.deleteGroup(req, res))
);

router.get(
  "/profile",
  requirePermission("business.profile.view"),
  asyncHandler((req, res) => businessController.getProfile(req, res))
);

router.put(
  "/profile",
  requirePermission("business.profile.update"),
  asyncHandler((req, res) => businessController.updateProfile(req, res))
);

router.get(
  "/bank-accounts",
  requirePermission("business.profile.view"),
  asyncHandler((req, res) => businessController.listBankAccounts(req, res))
);

router.post(
  "/bank-accounts",
  requirePermission("business.profile.update"),
  asyncHandler((req, res) => businessController.createBankAccount(req, res))
);

router.patch(
  "/bank-accounts/:bankAccountId",
  requirePermission("business.profile.update"),
  asyncHandler((req, res) => businessController.updateBankAccount(req, res))
);

router.delete(
  "/bank-accounts/:bankAccountId",
  requirePermission("business.profile.update"),
  asyncHandler((req, res) => businessController.deleteBankAccount(req, res))
);

router.get(
  "/settings",
  requirePermission("business.settings.view"),
  asyncHandler((req, res) => businessController.getSettings(req, res))
);

router.put(
  "/settings",
  requirePermission("business.settings.update"),
  asyncHandler((req, res) => businessController.updateSettings(req, res))
);

router.get(
  "/business-types",
  requirePermission("business.business_types.view"),
  asyncHandler((req, res) => businessController.listBusinessTypes(req, res))
);
router.post(
  "/business-types",
  requirePermission("business.business_types.manage"),
  asyncHandler((req, res) => businessController.createBusinessType(req, res))
);
router.put(
  "/business-types/:businessTypeId",
  requirePermission("business.business_types.manage"),
  asyncHandler((req, res) => businessController.updateBusinessType(req, res))
);
router.delete(
  "/business-types/:businessTypeId",
  requirePermission("business.business_types.manage"),
  asyncHandler((req, res) => businessController.deleteBusinessType(req, res))
);

router.get(
  "/industry-types",
  requirePermission("business.industry_types.view"),
  asyncHandler((req, res) => businessController.listIndustryTypes(req, res))
);
router.post(
  "/industry-types",
  requirePermission("business.industry_types.manage"),
  asyncHandler((req, res) => businessController.createIndustryType(req, res))
);
router.put(
  "/industry-types/:industryTypeId",
  requirePermission("business.industry_types.manage"),
  asyncHandler((req, res) => businessController.updateIndustryType(req, res))
);
router.delete(
  "/industry-types/:industryTypeId",
  requirePermission("business.industry_types.manage"),
  asyncHandler((req, res) => businessController.deleteIndustryType(req, res))
);

router.get(
  "/users",
  requirePermission("business.team.view"),
  asyncHandler((req, res) => businessController.getUsers(req, res))
);

router.post(
  "/users",
  requirePermission("business.team.invite"),
  asyncHandler((req, res) => businessController.createStaff(req, res))
);

router.patch(
  "/users/:businessUserId",
  requirePermission("business.team.manage"),
  asyncHandler((req, res) => businessController.updateStaffMembership(req, res))
);

router.get(
  "/dashboard",
  requirePermission("business.dashboard.view"),
  asyncHandler((req, res) => businessController.getDashboard(req, res))
);

export default router;

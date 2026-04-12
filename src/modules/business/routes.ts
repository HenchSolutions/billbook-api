import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { businessController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope verification
router.use(authenticateUser, enforceBusinessScope);

/**
 * GET /business/profile
 * @returns { id, name, gstin, pan, street, area, city, state, pincode, phone, email, taxType, financialYearStart, signatureUrl, logoUrl, isActive, createdAt, updatedAt }
 */
router.get(
  "/profile",
  asyncHandler((req, res) => businessController.getProfile(req, res))
);

/**
 * PUT /business/profile
 * @body { name, gstin?, pan?, street?, area?, city?, state?, pincode?, phone?, email?, taxType?, financialYearStart?, signatureUrl?, logoUrl?, ... }
 * @returns { ...updated business profile }
 */
router.put(
  "/profile",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.updateProfile(req, res))
);

/**
 * GET /business/settings — document numbering, default due days, FY for sequences
 */
router.get(
  "/settings",
  asyncHandler((req, res) => businessController.getSettings(req, res))
);

/**
 * PUT /business/settings — partial update, OWNER only
 */
router.put(
  "/settings",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.updateSettings(req, res))
);

/**
 * Business type options (global predefined + business custom)
 */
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

/**
 * Industry type options (global predefined + business custom)
 */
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

/**
 * GET /business/users — OWNER only (team directory)
 */
router.get(
  "/users",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.getUsers(req, res))
);

/**
 * POST /business/users — OWNER adds STAFF (new account, link existing user, or reactivate inactive STAFF)
 */
router.post(
  "/users",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.createStaff(req, res))
);

/**
 * PATCH /business/users/:businessUserId — OWNER activates/deactivates STAFF (not owners)
 */
router.patch(
  "/users/:businessUserId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => businessController.updateStaffMembership(req, res))
);

/**
 * GET /business/dashboard
 * @returns { business: { id, name, gstin, taxType }, metrics: { totalInvoices, totalAmount, totalItems, totalParties, revenueByMonth, topItems, topCustomers, ... } }
 */
router.get(
  "/dashboard",
  asyncHandler((req, res) => businessController.getDashboard(req, res))
);

export default router;

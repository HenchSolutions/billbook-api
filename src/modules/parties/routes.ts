import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { partyController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope verification
router.use(authenticateUser, enforceBusinessScope);

/**
 * POST /parties
 * @body { name, type: CUSTOMER|SUPPLIER, gstin?, email?, phone?, address?, city?, state?, postalCode?, openingBalance? }
 * @returns { id, businessId, name, type, gstin, email, phone, address, city, state, postalCode, openingBalance, createdAt }
 */
router.post(
  "/",
  asyncHandler((req, res) => partyController.createParty(req, res))
);

/**
 * GET /parties
 * @query { type?: CUSTOMER|SUPPLIER }
 * @returns { parties: [], count }
 */
router.get(
  "/",
  asyncHandler((req, res) => partyController.listParties(req, res))
);

/**
 * GET /parties/:partyId
 * @returns { id, name, type, gstin, email, phone, address, city, state, postalCode, openingBalance, createdAt }
 */
router.get(
  "/:partyId",
  asyncHandler((req, res) => partyController.getParty(req, res))
);

/**
 * PUT /parties/:partyId
 * @body { name?, type?, gstin?, email?, phone?, address?, city?, state?, postalCode?, openingBalance? }
 * @returns { ...updated party }
 */
router.put(
  "/:partyId",
  asyncHandler((req, res) => partyController.updateParty(req, res))
);

/**
 * DELETE /parties/:partyId
 * @returns { id, isDeleted: true }
 */
router.delete(
  "/:partyId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => partyController.deleteParty(req, res))
);

export default router;

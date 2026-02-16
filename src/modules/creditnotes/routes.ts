import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { creditNoteController } from "./controller.js";

const router = Router();

// All routes require authentication + business scope verification
router.use(authenticateUser, enforceBusinessScope);

/**
 * POST /credit-notes
 * @body { invoiceId, amount, reason? }
 * @returns { id, businessId, invoiceId, creditNoteNumber, amount, reason, status, createdAt }
 */
router.post(
  "/",
  asyncHandler((req, res) => creditNoteController.createCreditNote(req, res))
);

/**
 * GET /credit-notes
 * @query { invoiceId? }
 * @returns { creditNotes: [], count }
 */
router.get(
  "/",
  asyncHandler((req, res) => creditNoteController.listCreditNotes(req, res))
);

/**
 * GET /credit-notes/:creditNoteId
 * @returns { id, businessId, invoiceId, creditNoteNumber, amount, reason, status, createdAt }
 */
router.get(
  "/:creditNoteId",
  asyncHandler((req, res) => creditNoteController.getCreditNote(req, res))
);

/**
 * POST /credit-notes/:creditNoteId/finalize
 * @returns { ...finalized credit note }
 */
router.post(
  "/:creditNoteId/finalize",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => creditNoteController.finalizeCreditNote(req, res))
);

/**
 * DELETE /credit-notes/:creditNoteId
 * @returns { id, isDeleted: true }
 */
router.delete(
  "/:creditNoteId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => creditNoteController.deleteCreditNote(req, res))
);

export default router;

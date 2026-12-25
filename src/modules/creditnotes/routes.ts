import { Router } from "express";
import {
  authenticateUser,
  enforceBusinessScope,
  requirePermission,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { idempotencyGuard } from "../../middleware/idempotency.js";
import { creditNoteController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  requirePermission("credit_note.create"),
  idempotencyGuard(),
  asyncHandler((req, res) => creditNoteController.createCreditNote(req, res))
);

router.get(
  "/",
  requirePermission("credit_note.view"),
  asyncHandler((req, res) => creditNoteController.listCreditNotes(req, res))
);

router.put(
  "/:creditNoteId/allocations",
  requirePermission("credit_note.update"),
  asyncHandler((req, res) => creditNoteController.setAllocations(req, res))
);

router.get(
  "/:creditNoteId",
  requirePermission("credit_note.view"),
  asyncHandler((req, res) => creditNoteController.getCreditNote(req, res))
);

router.delete(
  "/:creditNoteId",
  requirePermission("credit_note.delete"),
  asyncHandler((req, res) => creditNoteController.deleteCreditNote(req, res))
);

export default router;

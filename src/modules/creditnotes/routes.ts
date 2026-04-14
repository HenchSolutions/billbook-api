import { Router } from "express";
import { authenticateUser, authorizeRole, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { creditNoteController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  asyncHandler((req, res) => creditNoteController.createCreditNote(req, res))
);

router.get(
  "/",
  asyncHandler((req, res) => creditNoteController.listCreditNotes(req, res))
);

router.get(
  "/:creditNoteId",
  asyncHandler((req, res) => creditNoteController.getCreditNote(req, res))
);

router.post(
  "/:creditNoteId/finalize",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => creditNoteController.finalizeCreditNote(req, res))
);

router.delete(
  "/:creditNoteId",
  authorizeRole("OWNER"),
  asyncHandler((req, res) => creditNoteController.deleteCreditNote(req, res))
);

export default router;

import { Router } from "express";
import { authenticateUser, enforceBusinessScope } from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { idempotencyGuard } from "../../middleware/idempotency.js";
import { partyController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  asyncHandler((req, res) => partyController.createParty(req, res))
);

router.get(
  "/",
  asyncHandler((req, res) => partyController.listParties(req, res))
);

router.get(
  "/:partyId/consignees",
  asyncHandler((req, res) => partyController.listPartyConsignees(req, res))
);

router.post(
  "/:partyId/consignees",
  asyncHandler((req, res) => partyController.createPartyConsignee(req, res))
);

router.put(
  "/:partyId/consignees/:consigneeId",
  asyncHandler((req, res) => partyController.updatePartyConsignee(req, res))
);

router.delete(
  "/:partyId/consignees/:consigneeId",
  asyncHandler((req, res) => partyController.deletePartyConsignee(req, res))
);

router.get(
  "/:partyId",
  asyncHandler((req, res) => partyController.getParty(req, res))
);

router.put(
  "/:partyId",
  asyncHandler((req, res) => partyController.updateParty(req, res))
);

router.get(
  "/:partyId/ledger",
  asyncHandler((req, res) => partyController.getPartyLedger(req, res))
);

router.get(
  "/:partyId/balance",
  asyncHandler((req, res) => partyController.getPartyBalance(req, res))
);

router.post(
  "/:partyId/payments",
  idempotencyGuard(),
  asyncHandler((req, res) => partyController.recordAdvancePayment(req, res))
);

router.get(
  "/:partyId/statement",
  asyncHandler((req, res) => partyController.getPartyStatement(req, res))
);

export default router;

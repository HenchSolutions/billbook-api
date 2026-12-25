import { Router } from "express";
import {
  authenticateUser,
  enforceBusinessScope,
  requireAnyPermission,
  requirePermission,
} from "../../middleware/auth.js";
import { asyncHandler } from "../../middleware/error.js";
import { idempotencyGuard } from "../../middleware/idempotency.js";
import { partyController } from "./controller.js";

const router = Router();

router.use(authenticateUser, enforceBusinessScope);

router.post(
  "/",
  requirePermission("party.create"),
  idempotencyGuard(),
  asyncHandler((req, res) => partyController.createParty(req, res))
);

router.get(
  "/",
  requirePermission("party.view"),
  asyncHandler((req, res) => partyController.listParties(req, res))
);

router.get(
  "/balances",
  requireAnyPermission(
    "party.ledger.customer.view",
    "party.ledger.vendor.view",
    "party.ledger.view"
  ),
  asyncHandler((req, res) => partyController.getPartyBalances(req, res))
);

router.get(
  "/:partyId/consignees",
  requirePermission("party.view"),
  asyncHandler((req, res) => partyController.listPartyConsignees(req, res))
);

router.post(
  "/:partyId/consignees",
  requirePermission("party.consignee.manage"),
  asyncHandler((req, res) => partyController.createPartyConsignee(req, res))
);

router.put(
  "/:partyId/consignees/:consigneeId",
  requirePermission("party.consignee.manage"),
  asyncHandler((req, res) => partyController.updatePartyConsignee(req, res))
);

router.delete(
  "/:partyId/consignees/:consigneeId",
  requirePermission("party.consignee.manage"),
  asyncHandler((req, res) => partyController.deletePartyConsignee(req, res))
);

router.get(
  "/:partyId",
  requirePermission("party.view"),
  asyncHandler((req, res) => partyController.getParty(req, res))
);

router.put(
  "/:partyId",
  requirePermission("party.update"),
  asyncHandler((req, res) => partyController.updateParty(req, res))
);

router.get(
  "/:partyId/ledger",
  requireAnyPermission(
    "party.ledger.customer.view",
    "party.ledger.vendor.view",
    "party.ledger.view"
  ),
  asyncHandler((req, res) => partyController.getPartyLedger(req, res))
);

router.get(
  "/:partyId/balance",
  requireAnyPermission(
    "party.ledger.customer.view",
    "party.ledger.vendor.view",
    "party.ledger.view"
  ),
  asyncHandler((req, res) => partyController.getPartyBalance(req, res))
);

router.post(
  "/:partyId/payments",
  requirePermission("party.payment.advance"),
  idempotencyGuard(),
  asyncHandler((req, res) => partyController.recordAdvancePayment(req, res))
);

router.get(
  "/:partyId/statement",
  requirePermission("party.statement.view"),
  asyncHandler((req, res) => partyController.getPartyStatement(req, res))
);

export default router;

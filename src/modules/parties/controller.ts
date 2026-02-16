import { Request, Response } from "express";
import { toPartyResponseDto } from "../../dtos/index.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { PartySchema } from "../../utils/validation.js";
import { partyService } from "./service.js";

export class PartyController {
  async createParty(req: Request, res: Response) {
    const validated = PartySchema.parse(req.body);

    const party = await partyService.createParty(
      getBusinessId(req),
      getUserId(req),
      validated,
      getUser(req).role
    );

    return ResponseHelper.created(res, toPartyResponseDto(party), "Party created successfully");
  }

  async getParty(req: Request, res: Response) {
    const { partyId } = req.params;
    const party = await partyService.getParty(parseInt(partyId), getBusinessId(req));
    return ResponseHelper.success(res, toPartyResponseDto(party), "Party retrieved successfully");
  }

  async listParties(req: Request, res: Response) {
    const { type } = req.query;
    const parties = await partyService.listParties(getBusinessId(req), type as string | undefined);
    return ResponseHelper.success(
      res,
      { parties: parties.map(toPartyResponseDto), count: parties.length },
      "Parties retrieved successfully"
    );
  }

  async updateParty(req: Request, res: Response) {
    const { partyId } = req.params;
    const validated = PartySchema.partial().parse(req.body);
    const updated = await partyService.updateParty(
      parseInt(partyId),
      getBusinessId(req),
      validated,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(res, toPartyResponseDto(updated), "Party updated successfully");
  }

  async deleteParty(req: Request, res: Response) {
    const { partyId } = req.params;
    const deleted = await partyService.deleteParty(
      parseInt(partyId),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(res, toPartyResponseDto(deleted), "Party deleted successfully");
  }
}

export const partyController = new PartyController();

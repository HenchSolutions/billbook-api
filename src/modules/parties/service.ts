import { eq } from "drizzle-orm";
import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { parties } from "../../db/schema/index.js";
import { PartySchema } from "../../utils/validation.js";
import { auditService } from "../audit/service.js";
import { partyRepository } from "./repository.js";

export class PartyService {
  async createParty(
    businessId: number,
    userId: number,
    data: z.infer<typeof PartySchema>,
    actorRole?: string
  ) {
    const party = await partyRepository.createParty({
      businessId,
      name: data.name,
      type: data.type,
      gstin: data.gstin ?? undefined,
      email: data.email,
      phone: data.phone,
      address: data.address,
      city: data.city,
      state: data.state,
      postalCode: data.postalCode,
      openingBalance: data.openingBalance,
    });

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "PARTY",
      party.id,
      {
        name: data.name,
        type: data.type,
      },
      actorRole
    );

    return party;
  }

  async getParty(partyId: number, businessId: number) {
    const party = await partyRepository.findOne([
      eq(parties.id, partyId),
      eq(parties.business_id, businessId),
    ]);
    if (!party) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    return party;
  }

  async listParties(businessId: number, type?: string) {
    return partyRepository.getPartiesByBusiness(businessId, type);
  }

  async updateParty(
    partyId: number,
    businessId: number,
    updates: Partial<z.infer<typeof PartySchema>>,
    userId: number,
    actorRole?: string
  ) {
    const party = await partyRepository.findOne([
      eq(parties.id, partyId),
      eq(parties.business_id, businessId),
    ]);
    if (!party) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });

    const updated = await partyRepository.update(partyId, {
      name: updates.name ?? party.name,
      type: updates.type ?? party.type,
      gstin: updates.gstin ?? party.gstin,
      email: updates.email ?? party.email,
      phone: updates.phone ?? party.phone,
      address: updates.address ?? party.address,
      city: updates.city ?? party.city,
      state: updates.state ?? party.state,
      postal_code: updates.postalCode ?? party.postal_code,
      opening_balance: updates.openingBalance ?? party.opening_balance,
    });
    if (!updated) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "PARTY",
      partyId,
      {
        changes: updates,
      },
      actorRole
    );

    return updated;
  }

  async deleteParty(partyId: number, businessId: number, userId: number, actorRole?: string) {
    const party = await partyRepository.findOne([
      eq(parties.id, partyId),
      eq(parties.business_id, businessId),
    ]);
    if (!party) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    const deleted = await partyRepository.deleteParty(partyId);
    if (!deleted) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    await auditService.logAction(
      businessId,
      userId,
      "DELETE",
      "PARTY",
      partyId,
      undefined,
      actorRole
    );
    return deleted;
  }
}

export const partyService = new PartyService();

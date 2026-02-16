import { eq } from "drizzle-orm";
import { db } from "../../db/client.js";
import { parties } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";

export class PartyRepository extends BaseRepository<typeof parties> {
  constructor() {
    super(db, parties, parties.id);
  }

  protected defaultScope() {
    return eq(parties.is_deleted, false);
  }

  async createParty(
    data: {
      businessId: number;
      name: string;
      type: string;
      gstin?: string;
      email?: string;
      phone?: string;
      address?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      openingBalance?: string;
    },
    tx?: DrizzleTx
  ) {
    return this.create(
      {
        business_id: data.businessId,
        name: data.name,
        type: data.type,
        gstin: data.gstin,
        email: data.email,
        phone: data.phone,
        address: data.address,
        city: data.city,
        state: data.state,
        postal_code: data.postalCode,
        opening_balance: data.openingBalance || "0",
        is_deleted: false,
      },
      tx
    );
  }

  async getPartyByIdAndBusiness(id: number, businessId: number) {
    return this.findOne([eq(parties.id, id), eq(parties.business_id, businessId)]);
  }

  async getPartiesByBusiness(
    businessId: number,
    type?: string,
    limit: number = 100,
    offset: number = 0
  ) {
    const where = type
      ? [eq(parties.business_id, businessId), eq(parties.type, type)]
      : [eq(parties.business_id, businessId)];
    return this.findMany({ where, limit, offset, orderBy: { column: parties.name } });
  }

  async deleteParty(id: number, tx?: DrizzleTx) {
    return this.update(
      id,
      { is_deleted: true, deleted_at: new Date(), updated_at: new Date() },
      tx
    );
  }
}

export const partyRepository = new PartyRepository();

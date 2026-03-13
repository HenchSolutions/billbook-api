import { and, asc, eq, or, ilike } from "drizzle-orm";
import { db } from "../../db/client.js";
import { parties } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { likePattern } from "../../utils/search.js";

export class PartyRepository extends BaseRepository<typeof parties> {
  constructor() {
    super(db, parties, parties.id);
  }

  protected defaultScope() {
    return eq(parties.is_active, true);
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
        is_active: true,
      },
      tx
    );
  }

  async getPartyByIdAndBusiness(
    id: number,
    businessId: number,
    opts?: { includeInactive?: boolean }
  ) {
    if (opts?.includeInactive) {
      const result = await this.db
        .select()
        .from(parties)
        .where(and(eq(parties.id, id), eq(parties.business_id, businessId)))
        .limit(1);
      return result[0];
    }
    return this.findOne([eq(parties.id, id), eq(parties.business_id, businessId)]);
  }

  /** List parties with optional type filter, search (name, email, phone, gstin, address, city, state), and pagination. */
  async getPartiesByBusiness(
    businessId: number,
    type?: string,
    limit: number = 100,
    offset: number = 0,
    opts?: { includeInactive?: boolean; search?: string }
  ) {
    const conditions = [eq(parties.business_id, businessId)];
    if (type) conditions.push(eq(parties.type, type));
    if (!opts?.includeInactive) conditions.push(eq(parties.is_active, true));

    const searchTerm =
      opts?.search != null && opts.search.trim() !== "" ? opts.search.trim() : null;
    if (searchTerm != null) {
      const pattern = likePattern(searchTerm);
      const searchCondition = or(
        ilike(parties.name, pattern),
        ilike(parties.email, pattern),
        ilike(parties.phone, pattern),
        ilike(parties.gstin, pattern),
        ilike(parties.address, pattern),
        ilike(parties.city, pattern),
        ilike(parties.state, pattern)
      );
      if (searchCondition) conditions.push(searchCondition);
    }

    const where = conditions.length === 1 ? conditions[0] : and(...conditions);
    const limitClamped = Math.min(Math.max(1, limit), 200);
    const offsetClamped = Math.max(0, offset);

    return this.db
      .select()
      .from(parties)
      .where(where)
      .orderBy(asc(parties.name))
      .limit(limitClamped)
      .offset(offsetClamped);
  }

  /** Set active state. Inactive parties are hidden from normal lists and lookups. */
  async setPartyActiveState(id: number, isActive: boolean, tx?: DrizzleTx) {
    return this.update(
      id,
      {
        is_active: isActive,
        updated_at: new Date(),
      },
      tx
    );
  }
}

export const partyRepository = new PartyRepository();

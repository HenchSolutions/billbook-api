import { and, asc, eq, or, ilike, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { parties } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";
import { likePattern } from "../../utils/search.js";

const PARTY_CODE_PREFIX = "P-";
const PARTY_CODE_PAD = 5;
const PARTY_CODE_LOCK_NAMESPACE = 5001;

export class PartyRepository extends BaseRepository<typeof parties> {
  constructor() {
    super(db, parties, parties.id);
  }

  protected defaultScope() {
    return eq(parties.is_active, true);
  }

  /** Get next party code for business (e.g. P-00001). */
  async getNextPartyCode(businessId: number, tx?: DrizzleTx): Promise<string> {
    const executor = tx ?? db;
    if (tx) {
      await executor.execute(
        sql`SELECT pg_advisory_xact_lock(${PARTY_CODE_LOCK_NAMESPACE}, ${businessId})`
      );
    }
    const rows = await executor
      .select({
        maxNum: sql<string>`MAX(COALESCE(NULLIF(regexp_replace(${parties.party_code}, '\\D', '', 'g'), ''), '0')::INTEGER)`,
      })
      .from(parties)
      .where(eq(parties.business_id, businessId));
    const next = (parseInt(rows[0]?.maxNum ?? "0", 10) + 1)
      .toString()
      .padStart(PARTY_CODE_PAD, "0");
    return `${PARTY_CODE_PREFIX}${next}`;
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
      contactPersonName?: string;
      contactPersonMobile?: string;
      createdBy?: number;
      updatedBy?: number;
      createdIp?: string;
      updatedIp?: string;
    },
    tx?: DrizzleTx
  ) {
    const partyCode = await this.getNextPartyCode(data.businessId, tx);
    return this.create(
      {
        business_id: data.businessId,
        party_code: partyCode,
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
        contact_person_name: data.contactPersonName ?? null,
        contact_person_mobile: data.contactPersonMobile ?? null,
        is_active: true,
        created_by: data.createdBy ?? null,
        updated_by: data.updatedBy ?? null,
        created_ip: data.createdIp ?? null,
        updated_ip: data.updatedIp ?? null,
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

    const [countResult, rows] = await Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(parties)
        .where(where),
      this.db
        .select()
        .from(parties)
        .where(where)
        .orderBy(asc(parties.name))
        .limit(limitClamped)
        .offset(offsetClamped),
    ]);

    return { parties: rows, total: countResult[0]?.count ?? 0 };
  }

  /** Set active state. Inactive parties are hidden from normal lists and lookups. */
  async setPartyActiveState(
    id: number,
    isActive: boolean,
    tx?: DrizzleTx,
    opts?: { updatedBy?: number; updatedIp?: string }
  ) {
    return this.update(
      id,
      {
        is_active: isActive,
        updated_at: new Date(),
        updated_by: opts?.updatedBy ?? undefined,
        updated_ip: opts?.updatedIp ?? undefined,
      },
      tx
    );
  }
}

export const partyRepository = new PartyRepository();

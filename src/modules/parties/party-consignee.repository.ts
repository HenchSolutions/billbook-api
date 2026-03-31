import { and, asc, count as drizzleCount, eq, type SQL } from "drizzle-orm";
import { db } from "../../db/client.js";
import { partyConsignees } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";

export class PartyConsigneeRepository extends BaseRepository<typeof partyConsignees> {
  constructor() {
    super(db, partyConsignees, partyConsignees.id);
  }

  async listByPartyId(partyId: number) {
    return this.db
      .select()
      .from(partyConsignees)
      .where(eq(partyConsignees.party_id, partyId))
      .orderBy(asc(partyConsignees.sort_order), asc(partyConsignees.id));
  }

  async getByIdAndPartyId(consigneeId: number, partyId: number) {
    const rows = await this.db
      .select()
      .from(partyConsignees)
      .where(and(eq(partyConsignees.id, consigneeId), eq(partyConsignees.party_id, partyId)))
      .limit(1);
    return rows[0];
  }

  async countByPartyId(partyId: number) {
    const rows = await this.db
      .select({ n: drizzleCount() })
      .from(partyConsignees)
      .where(eq(partyConsignees.party_id, partyId));
    return Number(rows[0]?.n ?? 0);
  }

  async clearDefaultForParty(partyId: number, tx?: DrizzleTx) {
    const whereClause = and(
      eq(partyConsignees.party_id, partyId),
      eq(partyConsignees.is_default, true)
    ) as SQL;
    return this.updateWhere(whereClause, { is_default: false, updated_at: new Date() }, tx);
  }
}

export const partyConsigneeRepository = new PartyConsigneeRepository();

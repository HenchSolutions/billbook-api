import { and, asc, eq, ne, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { businessBankAccounts } from "../../db/schema/index.js";
import { BaseRepository, type DrizzleTx } from "../../utils/base-repository.js";

export class BusinessBankAccountRepository extends BaseRepository<typeof businessBankAccounts> {
  constructor() {
    super(db, businessBankAccounts, businessBankAccounts.id);
  }

  async listByBusiness(businessId: number) {
    return db.query.businessBankAccounts.findMany({
      where: eq(businessBankAccounts.business_id, businessId),
      orderBy: [asc(businessBankAccounts.display_order), asc(businessBankAccounts.id)],
    });
  }

  async findByIdAndBusiness(id: number, businessId: number) {
    return db.query.businessBankAccounts.findFirst({
      where: and(eq(businessBankAccounts.id, id), eq(businessBankAccounts.business_id, businessId)),
    });
  }

  /** Primary account for auto-link on new SALE_INVOICE when the client omits `businessBankAccountId`. */
  async getDefaultAccountIdForBusiness(businessId: number): Promise<number | null> {
    const row = await db.query.businessBankAccounts.findFirst({
      where: and(
        eq(businessBankAccounts.business_id, businessId),
        eq(businessBankAccounts.is_default, true)
      ),
      columns: { id: true },
    });
    return row?.id ?? null;
  }

  /**
   * True when at least one saved account has the same fields required as legacy profile bank completion.
   */
  async hasCompleteBankDetailsRecord(businessId: number): Promise<boolean> {
    const row = await db
      .select({ id: businessBankAccounts.id })
      .from(businessBankAccounts)
      .where(
        and(
          eq(businessBankAccounts.business_id, businessId),
          sql`length(trim(coalesce(${businessBankAccounts.account_holder_name}, ''))) > 0`,
          sql`length(trim(coalesce(${businessBankAccounts.bank_account_number}, ''))) > 0`,
          sql`length(trim(coalesce(${businessBankAccounts.bank_name}, ''))) > 0`,
          sql`length(trim(coalesce(${businessBankAccounts.branch_name}, ''))) > 0`,
          sql`length(trim(coalesce(${businessBankAccounts.ifsc_code}, ''))) > 0`,
          sql`length(trim(coalesce(${businessBankAccounts.bank_city}, ''))) > 0`,
          sql`length(trim(coalesce(${businessBankAccounts.bank_state}, ''))) > 0`
        )
      )
      .limit(1);
    return row.length > 0;
  }

  private async clearOtherDefaults(tx: DrizzleTx, businessId: number, exceptId: number) {
    await tx
      .update(businessBankAccounts)
      .set({ is_default: false, updated_at: new Date() })
      .where(
        and(eq(businessBankAccounts.business_id, businessId), ne(businessBankAccounts.id, exceptId))
      );
  }

  async createForBusiness(
    businessId: number,
    row: {
      label: string | null;
      account_holder_name: string;
      bank_account_number: string;
      bank_name: string;
      branch_name: string;
      ifsc_code: string;
      bank_city: string;
      bank_state: string;
      is_default: boolean;
      display_order: number;
    }
  ) {
    return this.transaction(async (tx) => {
      const [created] = await tx
        .insert(businessBankAccounts)
        .values({
          business_id: businessId,
          label: row.label,
          account_holder_name: row.account_holder_name,
          bank_account_number: row.bank_account_number,
          bank_name: row.bank_name,
          branch_name: row.branch_name,
          ifsc_code: row.ifsc_code,
          bank_city: row.bank_city,
          bank_state: row.bank_state,
          is_default: row.is_default,
          display_order: row.display_order,
        })
        .returning();
      if (!created) throw new Error("Failed to create bank account");
      if (row.is_default) {
        await this.clearOtherDefaults(tx, businessId, created.id);
      }
      return created;
    });
  }

  async updateForBusiness(
    businessId: number,
    id: number,
    patch: Partial<{
      label: string | null;
      account_holder_name: string;
      bank_account_number: string;
      bank_name: string;
      branch_name: string;
      ifsc_code: string;
      bank_city: string;
      bank_state: string;
      is_default: boolean;
      display_order: number;
    }>
  ) {
    return this.transaction(async (tx) => {
      const [updated] = await tx
        .update(businessBankAccounts)
        .set({ ...patch, updated_at: new Date() })
        .where(
          and(eq(businessBankAccounts.id, id), eq(businessBankAccounts.business_id, businessId))
        )
        .returning();
      if (!updated) return null;
      if (patch.is_default === true) {
        await this.clearOtherDefaults(tx, businessId, id);
      }
      return updated;
    });
  }

  async deleteForBusiness(businessId: number, id: number): Promise<boolean> {
    const result = await db
      .delete(businessBankAccounts)
      .where(and(eq(businessBankAccounts.id, id), eq(businessBankAccounts.business_id, businessId)))
      .returning({ id: businessBankAccounts.id });
    return result.length > 0;
  }
}

export const businessBankAccountRepository = new BusinessBankAccountRepository();

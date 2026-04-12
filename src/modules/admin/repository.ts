import { and, desc, eq, gte, lte, ne, sql } from "drizzle-orm";
import { ADMIN_ORGANIZATION_CODE } from "../../constants/admin.js";
import { db } from "../../db/client.js";
import { businessTransactions, businesses, parties, users } from "../../db/schema/index.js";

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

export class AdminRepository {
  async listBusinesses(opts: { limit: number; offset: number }) {
    return db
      .select({
        id: businesses.id,
        businessName: businesses.name,
        ownerFirstName: users.first_name,
        ownerLastName: users.last_name,
        contactPersonMobile: businesses.contact_person_mobile,
        phone: businesses.phone,
        joiningDate: businesses.created_at,
        validityEnd: businesses.validity_end,
        organizationCode: businesses.organization_code,
      })
      .from(businesses)
      .innerJoin(users, eq(businesses.owner_id, users.id))
      .where(ne(businesses.organization_code, ADMIN_ORGANIZATION_CODE))
      .orderBy(desc(businesses.created_at))
      .limit(opts.limit)
      .offset(opts.offset);
  }

  async countBusinesses(): Promise<number> {
    const [row] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(businesses)
      .where(ne(businesses.organization_code, ADMIN_ORGANIZATION_CODE));
    return row?.c ?? 0;
  }

  async getBusinessById(businessId: number) {
    const [b] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
    return b ?? null;
  }

  private platformTransactionWhere(startDate: Date, endDate: Date, filterBusinessId?: number) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);
    const conds = [
      ne(businesses.organization_code, ADMIN_ORGANIZATION_CODE),
      gte(businessTransactions.created_at, start),
      lte(businessTransactions.created_at, end),
    ];
    if (filterBusinessId != null) {
      conds.push(eq(businessTransactions.business_id, filterBusinessId));
    }
    return and(...conds);
  }

  /**
   * All `business_transactions` for customer businesses (excludes admin org), optional single-tenant filter.
   */
  async listPlatformTransactions(opts: {
    startDate: Date;
    endDate: Date;
    limit: number;
    offset: number;
    businessId?: number;
  }) {
    const whereClause = this.platformTransactionWhere(
      opts.startDate,
      opts.endDate,
      opts.businessId
    );

    return db
      .select({
        id: businessTransactions.id,
        businessId: businessTransactions.business_id,
        businessName: businesses.name,
        organizationCode: businesses.organization_code,
        kind: businessTransactions.kind,
        amount: businessTransactions.amount,
        partyId: businessTransactions.party_id,
        partyName: parties.name,
        referenceType: businessTransactions.reference_type,
        referenceId: businessTransactions.reference_id,
        invoiceType: businessTransactions.invoice_type,
        invoiceNumber: businessTransactions.invoice_number,
        paymentCategory: businessTransactions.payment_category,
        paymentMethod: businessTransactions.payment_method,
        referenceNumber: businessTransactions.reference_number,
        notes: businessTransactions.notes,
        payeeName: businessTransactions.payee_name,
        expenseCategory: businessTransactions.expense_category,
        partyLedgerEntryId: businessTransactions.party_ledger_entry_id,
        createdAt: businessTransactions.created_at,
      })
      .from(businessTransactions)
      .innerJoin(businesses, eq(businessTransactions.business_id, businesses.id))
      .leftJoin(parties, eq(businessTransactions.party_id, parties.id))
      .where(whereClause)
      .orderBy(desc(businessTransactions.created_at), desc(businessTransactions.id))
      .limit(opts.limit)
      .offset(opts.offset);
  }

  async countPlatformTransactions(opts: {
    startDate: Date;
    endDate: Date;
    businessId?: number;
  }): Promise<number> {
    const whereClause = this.platformTransactionWhere(
      opts.startDate,
      opts.endDate,
      opts.businessId
    );

    const [row] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(businessTransactions)
      .innerJoin(businesses, eq(businessTransactions.business_id, businesses.id))
      .where(whereClause);

    return row?.c ?? 0;
  }
}

export const adminRepository = new AdminRepository();

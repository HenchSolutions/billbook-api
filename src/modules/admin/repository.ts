import { desc, eq, ne, sql } from "drizzle-orm";
import { ADMIN_ORGANIZATION_CODE } from "../../constants/admin.js";
import { db } from "../../db/client.js";
import { businesses, users } from "../../db/schema/index.js";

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
}

export const adminRepository = new AdminRepository();

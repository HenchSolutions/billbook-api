import { eq, and } from "drizzle-orm";
import { db } from "../../db/client";
import { users, businesses, businessUsers } from "../../db/schema";

interface CreateUserData {
  email: string;
  passwordHash: string;
  firstName?: string;
  lastName?: string;
}

interface SignupTransactionResult {
  user: typeof users.$inferSelect;
  business: typeof businesses.$inferSelect;
}

export class AuthRepository {
  async getUserByEmail(email: string) {
    const result = await db
      .select()
      .from(users)
      .where(eq(users.email, email.toLowerCase()))
      .limit(1);

    return result[0];
  }

  async getUserById(id: number) {
    const result = await db.select().from(users).where(eq(users.id, id)).limit(1);

    return result[0];
  }

  async getBusinessUser(businessId: number, userId: number) {
    const result = await db
      .select()
      .from(businessUsers)
      .where(and(eq(businessUsers.business_id, businessId), eq(businessUsers.user_id, userId)))
      .limit(1);

    return result[0];
  }

  async getUserBusinesses(userId: number) {
    const result = await db.select().from(businessUsers).where(eq(businessUsers.user_id, userId));

    return result;
  }

  /**
   * Creates a user, business, and business-user mapping atomically.
   * All DB writes go through this single transactional method.
   */
  async createUserWithBusiness(
    userData: CreateUserData,
    businessName: string
  ): Promise<SignupTransactionResult> {
    return await db.transaction(async (tx) => {
      const [newUser] = await tx
        .insert(users)
        .values({
          email: userData.email,
          password_hash: userData.passwordHash,
          first_name: userData.firstName,
          last_name: userData.lastName,
          is_active: true,
        })
        .returning();

      const [newBusiness] = await tx
        .insert(businesses)
        .values({
          owner_id: newUser.id,
          name: businessName,
          tax_type: "GST",
          financial_year_start: 4,
          is_active: true,
        })
        .returning();

      await tx.insert(businessUsers).values({
        business_id: newBusiness.id,
        user_id: newUser.id,
        role: "OWNER",
        is_active: true,
      });

      return { user: newUser, business: newBusiness };
    });
  }
}

export const authRepository = new AuthRepository();

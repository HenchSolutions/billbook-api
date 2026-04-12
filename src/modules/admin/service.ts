import { eq } from "drizzle-orm";
import { ADMIN_ORGANIZATION_CODE } from "../../constants/admin.js";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { businessValidityAudit, businesses } from "../../db/schema/index.js";
import type { AdminPlatformTransactionsResponseDto } from "../../dtos/reporting.dto.js";
import { toMoneyString } from "../../utils/money.js";
import { adminRepository } from "./repository.js";

export class AdminService {
  async listRegisteredBusinesses(limit: number, offset: number) {
    const [rows, total] = await Promise.all([
      adminRepository.listBusinesses({ limit, offset }),
      adminRepository.countBusinesses(),
    ]);

    const items = rows.map((r) => ({
      id: r.id,
      businessName: r.businessName,
      ownerName: [r.ownerFirstName, r.ownerLastName].filter(Boolean).join(" ").trim() || null,
      contactNo: r.contactPersonMobile ?? r.phone ?? null,
      joiningDate: r.joiningDate.toISOString(),
      validityEnd: r.validityEnd ? r.validityEnd.toISOString() : null,
      organizationCode: r.organizationCode,
    }));

    return { items, total, limit, offset };
  }

  async extendBusinessValidity(businessId: number, additionalDays: number, remarks: string) {
    const b = await adminRepository.getBusinessById(businessId);
    if (!b || b.organization_code === ADMIN_ORGANIZATION_CODE) {
      throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    }

    const now = new Date();
    const prevEnd = b.validity_end ? new Date(b.validity_end) : now;
    const base = prevEnd > now ? prevEnd : now;
    const newValidityEnd = new Date(base);
    newValidityEnd.setDate(newValidityEnd.getDate() + additionalDays);

    await db.transaction(async (tx) => {
      await tx
        .update(businesses)
        .set({ validity_end: newValidityEnd, updated_at: new Date() })
        .where(eq(businesses.id, businessId));

      await tx.insert(businessValidityAudit).values({
        business_id: businessId,
        previous_validity_end: b.validity_end ?? null,
        new_validity_end: newValidityEnd,
        remarks,
      });
    });

    return {
      businessId,
      previousValidityEnd: b.validity_end ? new Date(b.validity_end).toISOString() : null,
      newValidityEnd: newValidityEnd.toISOString(),
    };
  }

  async listPlatformTransactions(
    startDate: string,
    endDate: string,
    limit: number,
    offset: number,
    businessId?: number
  ): Promise<AdminPlatformTransactionsResponseDto> {
    const start = new Date(startDate);
    const end = new Date(endDate);

    const [rows, total] = await Promise.all([
      adminRepository.listPlatformTransactions({
        startDate: start,
        endDate: end,
        limit,
        offset,
        businessId,
      }),
      adminRepository.countPlatformTransactions({
        startDate: start,
        endDate: end,
        businessId,
      }),
    ]);

    return {
      period: { startDate, endDate },
      limit,
      offset,
      total,
      transactions: rows.map((r) => ({
        id: r.id,
        businessId: r.businessId,
        businessName: r.businessName,
        organizationCode: r.organizationCode,
        kind: r.kind,
        amount: toMoneyString(r.amount),
        partyId: r.partyId,
        partyName: r.partyName ?? null,
        referenceType: r.referenceType,
        referenceId: r.referenceId,
        invoiceType: r.invoiceType,
        invoiceNumber: r.invoiceNumber,
        paymentCategory: r.paymentCategory,
        paymentMethod: r.paymentMethod,
        referenceNumber: r.referenceNumber,
        notes: r.notes,
        payeeName: r.payeeName,
        expenseCategory: r.expenseCategory,
        partyLedgerEntryId: r.partyLedgerEntryId,
        createdAt: r.createdAt,
      })),
    };
  }
}

export const adminService = new AdminService();

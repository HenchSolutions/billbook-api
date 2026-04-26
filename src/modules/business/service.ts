import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { businessUsers, users } from "../../db/schema/index.js";
import type {
  BusinessSettingsResponseDto,
  BusinessUserQueryResult,
} from "../../dtos/business.dto.js";
import type {
  BusinessSettingsPatch,
  BusinessSettingsRow,
} from "../../types/business-settings.types.js";
import {
  formatChartMonthLabel,
  formatIsoDateInTimeZone,
  inferIanaTimeZoneFromCountry,
} from "../../utils/business-timezone.js";
import { emailService } from "../../utils/email.js";
import { hashPassword } from "../../utils/hash.js";
import { toMoneyString } from "../../utils/money.js";
import {
  BusinessProfileSchema,
  CreateStaffSchema,
  type UpdateBusinessSettingsInput,
} from "../../utils/validation/index.js";
import { authRepository } from "../auth/repository.js";
import { roleGroupRepository } from "../role-groups/repository.js";
import { businessRepository } from "./repository.js";
import { findBusinessSettings, upsertBusinessSettingsPatch } from "./settings.repository.js";
import { businessTypeRepository, industryTypeRepository } from "./type.repository.js";

function normalizeSettingsPrefix(v: string | null | undefined): string | null {
  if (v == null) return null;
  const t = v.trim();
  return t === "" ? null : t.slice(0, 20);
}

type DashboardTz = "UTC" | "Asia/Kolkata";

function toDashboardTz(country: string | null | undefined): DashboardTz {
  return inferIanaTimeZoneFromCountry(country) === "Asia/Kolkata" ? "Asia/Kolkata" : "UTC";
}

function mapDashboardLedgerEntryType(row: {
  kind: string;
  paymentCategory: string | null;
}): string {
  switch (row.kind) {
    case "SALE_INVOICE":
      return "SALE_INVOICE";
    case "PURCHASE_INVOICE":
      return "PURCHASE_INVOICE";
    case "SALE_RETURN":
      return "SALE_RETURN";
    case "PURCHASE_RETURN":
      return "PURCHASE_RETURN";
    case "RECEIPT":
      return "PARTY_RECEIPT";
    case "CREDIT_NOTE":
      return "CREDIT_NOTE";
    case "EXPENSE":
      return "EXPENSE";
    case "OUTBOUND_PAYMENT":
      if (row.paymentCategory === "PARTY_PAYMENT") return "PARTY_PAYMENT";
      if (row.paymentCategory === "SALE_RETURN_REFUND") return "SALE_RETURN_REFUND";
      return "OUTBOUND_PAYMENT";
    case "OPENING_BALANCE":
      return "OPENING_BALANCE";
    case "OPENING_BALANCE_ADJUSTMENT":
      return "OPENING_BALANCE_ADJUSTMENT";
    default:
      return row.kind;
  }
}

const DASHBOARD_HOME_TOP_LIMIT = 6;
const DASHBOARD_RECENT_LEDGER_ACTIVITY_LIMIT = 80;

function mapDashboardPaymentMode(method: string | null | undefined): string | null {
  if (method == null || method === "") return null;
  if (method === "OPENING_BALANCE") return null;
  const labels: Record<string, string> = {
    CASH: "Cash",
    CHEQUE: "Cheque",
    UPI: "UPI",
    BANK_TRANSFER: "Bank",
    CARD: "Card",
  };
  return labels[method] ?? method.replace(/_/g, " ");
}

export class BusinessService {
  async getBusinessProfile(businessId: number) {
    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    return business;
  }

  async updateBusinessProfile(businessId: number, updates: z.infer<typeof BusinessProfileSchema>) {
    const business = await this.getBusinessProfile(businessId);

    const extraDetailsJson = updates.extraDetails
      ? JSON.stringify(updates.extraDetails)
      : undefined;

    const updated = await businessRepository.update(businessId, {
      name: updates.name ?? business.name,
      country: updates.country ?? business.country,
      phone: updates.phone ?? business.phone,
      business_type: updates.businessType ?? business.business_type,
      industry_type: updates.industryType ?? business.industry_type,
      registration_type: updates.registrationType ?? business.registration_type,
      street: updates.street ?? business.street,
      area: updates.area ?? business.area,
      city: updates.city ?? business.city,
      state: updates.state ?? business.state,
      pincode: updates.pincode ?? business.pincode,
      gstin: updates.gstin ?? business.gstin,
      pan: updates.pan ?? business.pan,
      financial_year_start: updates.financialYearStart ?? business.financial_year_start,
      extra_details: extraDetailsJson ?? business.extra_details,
      signature_url: updates.signatureUrl ?? business.signature_url,
      logo_url: updates.logoUrl ?? business.logo_url,
      email: updates.email ?? business.email,
      account_holder_name:
        updates.accountHolderName === undefined
          ? business.account_holder_name
          : updates.accountHolderName,
      bank_account_number:
        updates.bankAccountNumber === undefined
          ? business.bank_account_number
          : updates.bankAccountNumber,
      bank_name: updates.bankName === undefined ? business.bank_name : updates.bankName,
      branch_name: updates.branchName === undefined ? business.branch_name : updates.branchName,
      ifsc_code: updates.ifscCode === undefined ? business.ifsc_code : updates.ifscCode,
      bank_city: updates.bankCity === undefined ? business.bank_city : updates.bankCity,
      bank_state: updates.bankState === undefined ? business.bank_state : updates.bankState,
      transfer_modes:
        updates.transferModes === undefined ? business.transfer_modes : updates.transferModes,
      tax_type: updates.taxType ?? business.tax_type,
      updated_at: new Date(),
    });

    if (!updated) {
      throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    }

    return updated;
  }

  async getBusinessUsers(businessId: number) {
    return businessRepository.getBusinessUsers(businessId);
  }

  /**
   * OWNER adds STAFF: new user, reactivates inactive STAFF, or links an existing BillBook user to this org.
   */
  async createStaffMember(
    businessId: number,
    input: z.infer<typeof CreateStaffSchema>
  ): Promise<BusinessUserQueryResult> {
    const email = input.email.toLowerCase().trim();
    const password = input.password;
    const firstName = input.firstName?.trim() || null;
    const lastName = input.lastName?.trim() || null;
    const roleGroupId = input.roleGroupId;

    const rg = await roleGroupRepository.findByIdForBusiness(roleGroupId, businessId);
    if (!rg?.is_active) {
      throw new ApiError(400, "Invalid or inactive role group", { code: ErrorCode.BAD_REQUEST });
    }

    const { membershipId, inviteMailPlan } = await db.transaction(async (tx) => {
      const [existingUser] = await tx.select().from(users).where(eq(users.email, email)).limit(1);

      if (!existingUser) {
        if (!password) {
          throw new ApiError(400, "Password is required when creating a new staff account", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        const passwordHash = await hashPassword(password);
        const [newUser] = await tx
          .insert(users)
          .values({
            email,
            password_hash: passwordHash,
            first_name: firstName,
            last_name: lastName,
            is_active: true,
            email_verified_at: new Date(),
          })
          .returning();

        const [bu] = await tx
          .insert(businessUsers)
          .values({
            business_id: businessId,
            user_id: newUser.id,
            role: "STAFF",
            role_group_id: roleGroupId,
            is_active: true,
          })
          .returning();

        return {
          membershipId: bu.id,
          inviteMailPlan: { kind: "credentials" as const, plainPassword: password },
        };
      }

      const [existingBu] = await tx
        .select()
        .from(businessUsers)
        .where(
          and(eq(businessUsers.business_id, businessId), eq(businessUsers.user_id, existingUser.id))
        )
        .limit(1);

      if (existingBu) {
        if (existingBu.is_active) {
          if (existingBu.role === "OWNER") {
            throw new ApiError(409, "This user is already an owner of this business", {
              code: ErrorCode.CONFLICT,
            });
          }
          throw new ApiError(409, "This user is already a member of this business", {
            code: ErrorCode.CONFLICT,
          });
        }
        if (existingBu.role !== "STAFF") {
          throw new ApiError(403, "Cannot reactivate this membership as staff", {
            code: ErrorCode.FORBIDDEN,
          });
        }
        if (!password) {
          throw new ApiError(400, "Password is required to reactivate this staff member", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        const passwordHash = await hashPassword(password);
        await tx
          .update(users)
          .set({
            password_hash: passwordHash,
            first_name: firstName ?? existingUser.first_name,
            last_name: lastName ?? existingUser.last_name,
            updated_at: new Date(),
          })
          .where(eq(users.id, existingUser.id));

        await tx
          .update(businessUsers)
          .set({
            is_active: true,
            role_group_id: roleGroupId,
            updated_at: new Date(),
          })
          .where(eq(businessUsers.id, existingBu.id));

        return {
          membershipId: existingBu.id,
          inviteMailPlan: { kind: "credentials" as const, plainPassword: password },
        };
      }

      const [newBu] = await tx
        .insert(businessUsers)
        .values({
          business_id: businessId,
          user_id: existingUser.id,
          role: "STAFF",
          role_group_id: roleGroupId,
          is_active: true,
        })
        .returning();

      const namePatch: {
        first_name?: string | null;
        last_name?: string | null;
        updated_at: Date;
      } = { updated_at: new Date() };
      if (firstName != null) namePatch.first_name = firstName;
      if (lastName != null) namePatch.last_name = lastName;
      if (firstName != null || lastName != null) {
        await tx.update(users).set(namePatch).where(eq(users.id, existingUser.id));
      }

      return {
        membershipId: newBu.id,
        inviteMailPlan: { kind: "linked_existing" as const },
      };
    });

    const row = await businessRepository.getBusinessUserMembershipById(businessId, membershipId);
    if (!row) {
      throw new ApiError(500, "Failed to load staff member after create", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const business = await businessRepository.findById(businessId);
    if (business) {
      try {
        const baseInput = {
          firstName: row.firstName ?? undefined,
          businessName: business.name,
          organizationCode: business.organization_code,
          loginEmail: row.email,
        };
        if (inviteMailPlan.kind === "credentials") {
          await emailService.sendStaffInviteEmail({
            to: row.email,
            input: {
              ...baseInput,
              variant: "credentials",
              plainPassword: inviteMailPlan.plainPassword,
            },
          });
        } else {
          await emailService.sendStaffInviteEmail({
            to: row.email,
            input: {
              ...baseInput,
              variant: "linked_existing",
            },
          });
        }
      } catch (e) {
        console.error("[staff-invite-email]", e);
      }
    }

    return row;
  }

  async updateStaffMembership(
    businessId: number,
    membershipId: number,
    input: { isActive?: boolean; roleGroupId?: number }
  ): Promise<BusinessUserQueryResult> {
    const row = await businessRepository.getBusinessUserMembershipById(businessId, membershipId);
    if (!row) {
      throw new ApiError(404, "Team member not found", { code: ErrorCode.NOT_FOUND });
    }
    if (row.role === "OWNER") {
      throw new ApiError(403, "Owner memberships cannot be updated from this endpoint", {
        code: ErrorCode.FORBIDDEN,
      });
    }

    if (input.roleGroupId != null) {
      const group = await roleGroupRepository.findByIdForBusiness(input.roleGroupId, businessId);
      if (!group?.is_active) {
        throw new ApiError(400, "Invalid or inactive role group", { code: ErrorCode.BAD_REQUEST });
      }
      await businessRepository.setBusinessUserRoleGroup(
        businessId,
        membershipId,
        input.roleGroupId
      );
    }

    if (input.isActive !== undefined) {
      await businessRepository.setBusinessUserMembershipActive(
        businessId,
        membershipId,
        input.isActive
      );

      if (!input.isActive) {
        await authRepository.clearRefreshTokenHash(row.userId);
      }
    }

    const updated = await businessRepository.getBusinessUserMembershipById(
      businessId,
      membershipId
    );
    if (!updated) {
      throw new ApiError(404, "Team member not found", { code: ErrorCode.NOT_FOUND });
    }
    return updated;
  }

  async listBusinessTypes(businessId: number, opts?: { search?: string; limit?: number }) {
    return businessTypeRepository.listForBusiness(businessId, opts);
  }

  async createBusinessType(businessId: number, userId: number, input: { name: string }) {
    const name = input.name.trim();
    const exists = await businessTypeRepository.existsByName(businessId, name);
    if (exists) {
      throw new ApiError(409, "Business type with this name already exists", {
        code: ErrorCode.CONFLICT,
      });
    }
    return businessTypeRepository.createCustom({ businessId, name, createdBy: userId });
  }

  async updateBusinessType(businessTypeId: number, businessId: number, input: { name: string }) {
    const existing = await businessTypeRepository.getById(businessTypeId);
    if (!existing) {
      throw new ApiError(404, "Business type not found", { code: ErrorCode.NOT_FOUND });
    }
    if (existing.business_id !== businessId) {
      throw new ApiError(403, "Cannot update a predefined business type", {
        code: ErrorCode.FORBIDDEN,
      });
    }
    const name = input.name.trim();
    const exists = await businessTypeRepository.existsByNameExcluding(
      businessId,
      name,
      businessTypeId
    );
    if (exists) {
      throw new ApiError(409, "Business type with this name already exists", {
        code: ErrorCode.CONFLICT,
      });
    }
    const updated = await businessTypeRepository.updateCustom(businessTypeId, businessId, name);
    if (!updated) {
      throw new ApiError(404, "Business type not found", { code: ErrorCode.NOT_FOUND });
    }
    return updated;
  }

  async deleteBusinessType(businessTypeId: number, businessId: number) {
    const existing = await businessTypeRepository.getById(businessTypeId);
    if (!existing) {
      throw new ApiError(404, "Business type not found", { code: ErrorCode.NOT_FOUND });
    }
    if (existing.business_id !== businessId) {
      throw new ApiError(403, "Cannot delete a predefined business type", {
        code: ErrorCode.FORBIDDEN,
      });
    }
    const deleted = await businessTypeRepository.deleteCustom(businessTypeId, businessId);
    if (!deleted) {
      throw new ApiError(404, "Business type not found", { code: ErrorCode.NOT_FOUND });
    }
    return deleted;
  }

  async listIndustryTypes(businessId: number, opts?: { search?: string; limit?: number }) {
    return industryTypeRepository.listForBusiness(businessId, opts);
  }

  async createIndustryType(businessId: number, userId: number, input: { name: string }) {
    const name = input.name.trim();
    const exists = await industryTypeRepository.existsByName(businessId, name);
    if (exists) {
      throw new ApiError(409, "Industry type with this name already exists", {
        code: ErrorCode.CONFLICT,
      });
    }
    return industryTypeRepository.createCustom({ businessId, name, createdBy: userId });
  }

  async updateIndustryType(industryTypeId: number, businessId: number, input: { name: string }) {
    const existing = await industryTypeRepository.getById(industryTypeId);
    if (!existing) {
      throw new ApiError(404, "Industry type not found", { code: ErrorCode.NOT_FOUND });
    }
    if (existing.business_id !== businessId) {
      throw new ApiError(403, "Cannot update a predefined industry type", {
        code: ErrorCode.FORBIDDEN,
      });
    }
    const name = input.name.trim();
    const exists = await industryTypeRepository.existsByNameExcluding(
      businessId,
      name,
      industryTypeId
    );
    if (exists) {
      throw new ApiError(409, "Industry type with this name already exists", {
        code: ErrorCode.CONFLICT,
      });
    }
    const updated = await industryTypeRepository.updateCustom(industryTypeId, businessId, name);
    if (!updated) {
      throw new ApiError(404, "Industry type not found", { code: ErrorCode.NOT_FOUND });
    }
    return updated;
  }

  async deleteIndustryType(industryTypeId: number, businessId: number) {
    const existing = await industryTypeRepository.getById(industryTypeId);
    if (!existing) {
      throw new ApiError(404, "Industry type not found", { code: ErrorCode.NOT_FOUND });
    }
    if (existing.business_id !== businessId) {
      throw new ApiError(403, "Cannot delete a predefined industry type", {
        code: ErrorCode.FORBIDDEN,
      });
    }
    const deleted = await industryTypeRepository.deleteCustom(industryTypeId, businessId);
    if (!deleted) {
      throw new ApiError(404, "Industry type not found", { code: ErrorCode.NOT_FOUND });
    }
    return deleted;
  }

  async getBusinessDashboard(businessId: number) {
    const business = await this.getBusinessProfile(businessId);
    const tz = toDashboardTz(business.country ?? null);
    const snapshotDate = formatIsoDateInTimeZone(new Date(), tz);

    const [
      metrics,
      revenueByMonthInvoices,
      revenueByMonthCredits,
      topItems,
      topCustomers,
      statusBreakdown,
      paymentStatus,
      recentInvoices,
      ledgerAgg,
      totalPaidFromLedger,
      netRevenueTotals,
      totalPayablesStr,
      overdueReceivablesStr,
      overduePayablesStr,
      topVendorsRows,
      todaySalesStr,
      monthSalesInvoicesStr,
      creditNotesMonthStr,
      monthPurchaseStr,
      expenseMonthStr,
      cashBankProxyStr,
      purchaseByMonthRows,
      ledgerActivityRows,
      stockPulse,
    ] = await Promise.all([
      businessRepository.getBusinessMetrics(businessId),
      businessRepository.getRevenueByMonth(businessId, 12),
      businessRepository.getCreditNotesByMonth(businessId, 12),
      businessRepository.getTopItems(businessId, 5),
      businessRepository.getTopCustomers(businessId, DASHBOARD_HOME_TOP_LIMIT),
      businessRepository.getInvoiceStatusBreakdown(businessId),
      businessRepository.getPaymentStatusBreakdown(businessId),
      businessRepository.getRecentInvoices(businessId, 12),
      businessRepository.getLedgerBalanceAggregates(businessId),
      businessRepository.getTotalPaidFromLedger(businessId),
      businessRepository.getNetRevenueTotals(businessId),
      businessRepository.getTotalPayablesAmount(businessId),
      businessRepository.getOverdueReceivablesAmount(businessId, tz),
      businessRepository.getOverduePayablesAmount(businessId, tz),
      businessRepository.getTopVendorsByPayable(businessId, DASHBOARD_HOME_TOP_LIMIT),
      businessRepository.getSalesNetForZonedDay(businessId, tz),
      businessRepository.getSalesNetForZonedMonth(businessId, tz),
      businessRepository.getCreditNotesTotalForZonedMonth(businessId, tz),
      businessRepository.getPurchaseNetForZonedMonth(businessId, tz),
      businessRepository.getExpenseOutboundTotalForZonedMonth(businessId, tz),
      businessRepository.getCashAndBankBalanceProxy(businessId),
      businessRepository.getPurchaseByMonth(businessId, 12),
      businessRepository.getRecentLedgerActivityRows(
        businessId,
        DASHBOARD_RECENT_LEDGER_ACTIVITY_LIMIT,
        0
      ),
      businessRepository.getDashboardStockPulse(businessId),
    ]);

    const customerBalanceMap = await businessRepository.getLatestRunningBalancesForPartyIds(
      businessId,
      topCustomers.map((c) => c.partyId)
    );

    const byMonth = new Map<string, { month: string; revenue: number; invoiceCount: number }>();
    for (const r of revenueByMonthInvoices) {
      byMonth.set(r.month, {
        month: r.month,
        revenue: Number(r.revenue || 0),
        invoiceCount: Number(r.invoiceCount || 0),
      });
    }
    for (const c of revenueByMonthCredits) {
      const existing = byMonth.get(c.month) ?? { month: c.month, revenue: 0, invoiceCount: 0 };
      existing.revenue = existing.revenue - Number(c.credited || 0);
      byMonth.set(c.month, existing);
    }
    const revenueByMonth = Array.from(byMonth.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    const totalReceivables = Number(ledgerAgg.totalReceivables || 0);
    const totalAdvanceBalance = Number(ledgerAgg.totalAdvanceBalance || 0);
    const netOutstanding = Number(ledgerAgg.netOutstanding || 0);

    const totalRevenueNet =
      Number(netRevenueTotals.totalInvoiced || 0) - Number(netRevenueTotals.totalCredited || 0);
    const totalPaid = Number(totalPaidFromLedger || 0);
    const totalInvoicedGross = Number(netRevenueTotals.totalInvoiced || 0);
    const totalCredited = Number(netRevenueTotals.totalCredited || 0);
    const totalPaidFromInvoiceField = Number(metrics.invoices?.totalPaid || 0);

    const monthSalesNet = Number(monthSalesInvoicesStr || 0) - Number(creditNotesMonthStr || 0);
    const monthPurchaseNet = Number(monthPurchaseStr || 0);
    const expenseMonthNum = Number(expenseMonthStr || 0);
    const monthProfit = monthSalesNet - monthPurchaseNet - expenseMonthNum;
    const marginNumerator = monthSalesNet - monthPurchaseNet;
    const grossMarginPercent =
      monthSalesNet !== 0 ? Math.round((10000 * marginNumerator) / monthSalesNet) / 100 : 0;

    const purchaseAmountByYm = new Map(
      purchaseByMonthRows.map((r) => [r.month, Number(r.purchase || 0)])
    );
    const allYmKeys = new Set([
      ...revenueByMonth.map((r) => r.month),
      ...purchaseByMonthRows.map((r) => r.month),
    ]);
    const salesVsPurchaseByMonth = Array.from(allYmKeys)
      .sort()
      .map((ym) => {
        const sales = revenueByMonth.find((r) => r.month === ym)?.revenue ?? 0;
        const purchase = purchaseAmountByYm.get(ym) ?? 0;
        return {
          month: formatChartMonthLabel(ym),
          sales,
          purchase,
          sale: sales,
          purchases: purchase,
        };
      });

    const totalItemsCount = Number(metrics.items?.totalItems || 0);

    return {
      business: {
        id: business.id,
        name: business.name,
        gstin: business.gstin,
        taxType: business.tax_type,
      },
      totalInvoices: Number(metrics.invoices?.totalInvoices || 0),
      totalRevenue: totalRevenueNet,
      totalInvoicedGross,
      totalCredited,
      totalRevenueNet: totalRevenueNet,
      totalPaid,
      totalPaidFromLedger: totalPaid,
      totalPaidFromInvoiceField,
      totalOutstanding: netOutstanding,
      totalReceivables,
      totalAdvanceBalance,
      netOutstanding,
      totalItems: totalItemsCount,
      totalProducts: totalItemsCount,
      totalParties: Number(metrics.parties?.totalParties || 0),
      revenueByMonth,
      topItems: topItems.map((row) => ({
        itemId: row.itemId,
        itemName: row.itemName,
        totalRevenue: Number(row.totalRevenue || 0),
        totalQuantity: Number(row.totalQuantity || 0),
      })),
      topCustomers: topCustomers.map((item) => ({
        partyId: item.partyId,
        partyName: item.partyName,
        totalRevenue: Number(item.totalRevenue || 0),
        invoiceCount: Number(item.invoiceCount || 0),
        totalOutstanding: Number(customerBalanceMap.get(item.partyId) ?? 0),
      })),
      invoiceStatusBreakdown: statusBreakdown.map((item) => ({
        status: item.status,
        count: Number(item.count || 0),
        totalAmount: Number(item.totalAmount || 0),
      })),
      paymentStatusBreakdown: paymentStatus.map((item) => ({
        status: item.status,
        count: Number(item.count || 0),
        totalAmount: Number(item.totalAmount || 0),
        totalPaid: Number(item.totalPaid || 0),
      })),
      recentInvoices: recentInvoices.map((item) => ({
        id: item.id,
        invoiceNumber: item.invoiceNumber,
        invoiceDate: item.invoiceDate,
        partyName: item.partyName,
        totalAmount: Number(item.totalAmount || 0),
        paidAmount: Number(item.paidAmount || 0),
        status: item.status,
      })),
      snapshotDate,
      todaySales: Number(todaySalesStr || 0),
      monthSales: monthSalesNet,
      totalPayables: Number(totalPayablesStr || 0),
      overdueReceivables: Number(overdueReceivablesStr || 0),
      overduePayables: Number(overduePayablesStr || 0),
      cashAndBankBalance: Number(cashBankProxyStr || 0),
      monthProfit,
      salesVsPurchaseByMonth,
      topVendors: topVendorsRows.map((v) => {
        const totalPayable = Number(v.totalPayable || 0);
        const documentCount = v.documentCount ?? 0;
        return {
          partyId: v.partyId,
          partyName: v.partyName,
          totalPayable,
          totalAmount: totalPayable,
          payable: totalPayable,
          documentCount,
          invoiceCount: documentCount,
        };
      }),
      stockPulse,
      recentLedgerActivity: ledgerActivityRows.map((row) => {
        const entryType = mapDashboardLedgerEntryType({
          kind: row.kind,
          paymentCategory: row.paymentCategory,
        });
        const amount = Number(row.amount || 0);
        return {
          id: row.id,
          occurredAt: row.occurredAt,
          entryType,
          type: entryType,
          partyName: row.partyName || "",
          amount,
          totalAmount: amount,
          mode: mapDashboardPaymentMode(row.paymentMethod),
        };
      }),
      summaryRevenue: monthSalesNet,
      summaryPurchase: monthPurchaseNet,
      summaryProfit: monthProfit,
      grossMarginPercent,
    };
  }

  private buildSettingsDto(
    business: { financial_year_start: number },
    row: BusinessSettingsRow | null
  ): BusinessSettingsResponseDto {
    const fySetting = row?.financial_year_start_month ?? null;
    const fy = fySetting ?? business.financial_year_start;
    return {
      invoicePrefix: (row?.invoice_prefix ?? "INV").trim() || "INV",
      invoiceSequenceStart: row?.invoice_sequence_start ?? 1,
      saleReturnPrefix: (row?.sale_return_prefix ?? "SR").trim() || "SR",
      saleReturnSequenceStart: row?.sale_return_sequence_start ?? 1,
      purchaseInvoicePrefix: (row?.purchase_invoice_prefix ?? "PINV").trim() || "PINV",
      purchaseInvoiceSequenceStart: row?.purchase_invoice_sequence_start ?? 1,
      purchaseReturnPrefix: (row?.purchase_return_prefix ?? "PRT").trim() || "PRT",
      purchaseReturnSequenceStart: row?.purchase_return_sequence_start ?? 1,
      receiptPrefix: (row?.receipt_prefix ?? "REC").trim() || "REC",
      receiptSequenceStart: row?.receipt_sequence_start ?? 1,
      paymentPrefix: (row?.payment_prefix ?? "PAY").trim() || "PAY",
      paymentSequenceStart: row?.payment_sequence_start ?? 1,
      defaultDueDays: row?.default_due_days ?? null,
      financialYearStartMonth: fy,
      financialYearStartMonthSource: fySetting != null ? "business_settings" : "business_profile",
      businessProfileFinancialYearStart: business.financial_year_start,
      defaultSellingPriceMarginPercent:
        row?.default_selling_price_margin_percent != null
          ? toMoneyString(row.default_selling_price_margin_percent)
          : null,
    };
  }

  /** Effective document numbering + optional default due days (any authenticated member). */
  async getBusinessSettings(businessId: number): Promise<BusinessSettingsResponseDto> {
    const business = await this.getBusinessProfile(businessId);
    const row = await findBusinessSettings(businessId);
    return this.buildSettingsDto(business, row);
  }

  /** Partial update; OWNER only (enforced on route). Null clears override. */
  async updateBusinessSettings(
    businessId: number,
    input: UpdateBusinessSettingsInput
  ): Promise<BusinessSettingsResponseDto> {
    await this.getBusinessProfile(businessId);
    const patch: BusinessSettingsPatch = {};
    if (input.invoicePrefix !== undefined) {
      patch.invoice_prefix = normalizeSettingsPrefix(input.invoicePrefix);
    }
    if (input.invoiceSequenceStart !== undefined) {
      patch.invoice_sequence_start = input.invoiceSequenceStart;
    }
    if (input.saleReturnPrefix !== undefined) {
      patch.sale_return_prefix = normalizeSettingsPrefix(input.saleReturnPrefix);
    }
    if (input.saleReturnSequenceStart !== undefined) {
      patch.sale_return_sequence_start = input.saleReturnSequenceStart;
    }
    if (input.purchaseInvoicePrefix !== undefined) {
      patch.purchase_invoice_prefix = normalizeSettingsPrefix(input.purchaseInvoicePrefix);
    }
    if (input.purchaseInvoiceSequenceStart !== undefined) {
      patch.purchase_invoice_sequence_start = input.purchaseInvoiceSequenceStart;
    }
    if (input.purchaseReturnPrefix !== undefined) {
      patch.purchase_return_prefix = normalizeSettingsPrefix(input.purchaseReturnPrefix);
    }
    if (input.purchaseReturnSequenceStart !== undefined) {
      patch.purchase_return_sequence_start = input.purchaseReturnSequenceStart;
    }
    if (input.receiptPrefix !== undefined) {
      patch.receipt_prefix = normalizeSettingsPrefix(input.receiptPrefix);
    }
    if (input.receiptSequenceStart !== undefined) {
      patch.receipt_sequence_start = input.receiptSequenceStart;
    }
    if (input.paymentPrefix !== undefined) {
      patch.payment_prefix = normalizeSettingsPrefix(input.paymentPrefix);
    }
    if (input.paymentSequenceStart !== undefined) {
      patch.payment_sequence_start = input.paymentSequenceStart;
    }
    if (input.defaultDueDays !== undefined) {
      patch.default_due_days = input.defaultDueDays;
    }
    if (input.defaultSellingPriceMarginPercent !== undefined) {
      patch.default_selling_price_margin_percent = input.defaultSellingPriceMarginPercent;
    }
    if (input.financialYearStartMonth !== undefined) {
      patch.financial_year_start_month = input.financialYearStartMonth;
    }
    await upsertBusinessSettingsPatch(businessId, patch);
    return this.getBusinessSettings(businessId);
  }
}

export const businessService = new BusinessService();

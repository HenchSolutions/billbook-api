import { and, desc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import {
  businessUsers,
  invoiceTemplateAssignments,
  invoiceTemplateVersions,
  users,
} from "../../db/schema/index.js";
import type {
  BusinessDashboardResponseDto,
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
import { getSignedUrl } from "../../utils/storage.js";
import {
  BusinessProfileSchema,
  CreateBusinessBankAccountSchema,
  CreateStaffSchema,
  UpdateBusinessBankAccountSchema,
  type UpdateBusinessSettingsInput,
} from "../../utils/validation/index.js";
import { authRepository } from "../auth/repository.js";
import { roleGroupRepository } from "../role-groups/repository.js";
import { businessBankAccountRepository } from "./bank-account.repository.js";
import { businessRepository } from "./repository.js";
import { findBusinessSettings, upsertBusinessSettingsPatch } from "./settings.repository.js";
import { businessTypeRepository, industryTypeRepository } from "./type.repository.js";

function normalizeSettingsPrefix(v: string | null | undefined): string | null {
  if (v == null) return null;
  const t = v.trim();
  return t === "" ? null : t.slice(0, 20);
}

type DashboardTz = "UTC" | "Asia/Kolkata";

type BusinessTemplateSettings = {
  selectedInvoiceTemplateVersionId: number | null;
  effectiveInvoiceTemplateVersionId: number | null;
  platformDefaultInvoiceTemplateVersionId: number | null;
  invoiceTemplateOptions: Array<{
    templateId: number;
    templateVersionId: number;
    name: string;
    slug: string;
    previewUrl: string | null;
  }>;
};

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
/** Trailing months in sales-vs-purchase chart when filter is monthly (aligned with KPI timezone rules). */
const DASHBOARD_MONTHLY_CHART_MONTHS = 12;
/** Longer window for "all time" KPI so the chart is less misleading vs lifetime totals. */
const DASHBOARD_OVERALL_CHART_MONTHS = 36;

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
        await authRepository.deleteAllSessions(row.userId);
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

  async getBusinessDashboard(
    businessId: number,
    query: {
      filter?: "monthly" | "overall" | "custom";
      startDate?: string;
      endDate?: string;
    } = {}
  ): Promise<BusinessDashboardResponseDto> {
    const business = await this.getBusinessProfile(businessId);
    const tz = toDashboardTz(business.country ?? null);
    const snapshotDate = formatIsoDateInTimeZone(new Date(), tz);

    const period:
      | { kind: "monthly" }
      | { kind: "overall" }
      | { kind: "range"; start: Date; end: Date; startYmd: string; endYmd: string } =
      query.startDate && query.endDate
        ? {
            kind: "range",
            start: new Date(query.startDate),
            end: new Date(query.endDate),
            startYmd: query.startDate,
            endYmd: query.endDate,
          }
        : query.filter === "overall"
          ? { kind: "overall" }
          : { kind: "monthly" };

    const chartTrailingMonths =
      period.kind === "range"
        ? null
        : period.kind === "overall"
          ? DASHBOARD_OVERALL_CHART_MONTHS
          : DASHBOARD_MONTHLY_CHART_MONTHS;

    const effectiveFilter: BusinessDashboardResponseDto["filter"] =
      period.kind === "range" ? "custom" : period.kind === "overall" ? "overall" : "monthly";

    const salesPeriod = period.kind === "monthly" ? { kind: period.kind, tz } : period;
    const isOverall = period.kind === "overall";
    const isRange = period.kind === "range";

    const [
      revenueByMonthInvoices,
      topCustomersRows,
      totalReceivablesCustomerStr,
      totalPayablesStr,
      overdueReceivablesStr,
      overduePayablesStr,
      topVendorsRows,
      todaySalesStr,
      salesInvoicesStr,
      purchaseInvoicesStr,
      expenseStr,
      cashBankProxyStr,
      purchaseByMonthRows,
      stockCostByMonthRows,
      ledgerActivityRows,
      stockPulse,
      stockEntryCostStr,
      salesTaxStr,
      costOfGoodsSoldStr,
    ] = await Promise.all([
      isRange
        ? businessRepository.getRevenueByMonthInDateRange(businessId, period.start, period.end)
        : businessRepository.getRevenueByMonth(businessId, chartTrailingMonths ?? 12),
      businessRepository.getTopCustomers(businessId, DASHBOARD_HOME_TOP_LIMIT),
      businessRepository.getTotalCustomerReceivablesAmount(businessId),
      businessRepository.getTotalPayablesAmount(businessId),
      businessRepository.getOverdueReceivablesAmount(businessId, tz),
      businessRepository.getOverduePayablesAmount(businessId, tz),
      businessRepository.getTopVendorsByPayable(businessId, DASHBOARD_HOME_TOP_LIMIT),
      businessRepository.getSalesNetForZonedDay(businessId, tz),
      isRange
        ? businessRepository.getSalesNetForDateRange(businessId, period.start, period.end)
        : isOverall
          ? businessRepository.getSalesNetAllTime(businessId)
          : businessRepository.getSalesNetForZonedMonth(businessId, tz),
      isRange
        ? businessRepository.getPurchaseNetForDateRange(businessId, period.start, period.end)
        : isOverall
          ? businessRepository.getPurchaseNetAllTime(businessId)
          : businessRepository.getPurchaseNetForZonedMonth(businessId, tz),
      isRange
        ? businessRepository.getExpenseOutboundTotalForDateRange(
            businessId,
            period.start,
            period.end
          )
        : isOverall
          ? businessRepository.getExpenseOutboundAllTime(businessId)
          : businessRepository.getExpenseOutboundTotalForZonedMonth(businessId, tz),
      businessRepository.getCashAndBankBalanceProxy(businessId),
      isRange
        ? businessRepository.getPurchaseByMonthInDateRange(businessId, period.start, period.end)
        : businessRepository.getPurchaseByMonth(businessId, chartTrailingMonths ?? 12),
      isRange
        ? businessRepository.getStockEntryCostByMonthInDateRangeYmd(
            businessId,
            period.startYmd,
            period.endYmd
          )
        : businessRepository.getStockEntryCostByMonth(businessId, chartTrailingMonths ?? 12),
      businessRepository.getRecentLedgerActivityRows(
        businessId,
        DASHBOARD_RECENT_LEDGER_ACTIVITY_LIMIT,
        0
      ),
      businessRepository.getDashboardStockPulse(businessId),
      isRange
        ? businessRepository.getStockEntryCostForDateRange(
            businessId,
            period.startYmd,
            period.endYmd
          )
        : isOverall
          ? businessRepository.getStockEntryCostAllTime(businessId)
          : businessRepository.getStockEntryCostForZonedMonth(businessId, tz),
      businessRepository.getNetSalesTax(businessId, salesPeriod),
      // An unregistered shop can't claim back the GST it paid, so for it that GST is a cost.
      businessRepository.getCostOfGoodsSold(businessId, salesPeriod, {
        includeGst: !business.gstin,
      }),
    ]);

    const byMonth = new Map<string, { month: string; revenue: number; invoiceCount: number }>();
    for (const r of revenueByMonthInvoices) {
      byMonth.set(r.month, {
        month: r.month,
        revenue: Number(r.revenue || 0),
        invoiceCount: Number(r.invoiceCount || 0),
      });
    }
    const revenueByMonth = Array.from(byMonth.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    const totalReceivables = Number(totalReceivablesCustomerStr || 0);

    /** FINAL SALE_INVOICE − SALE_RETURN (`invoice_date` in scope). */
    const invoiceSalesNet = Number(salesInvoicesStr || 0);
    const totalRevenueNet = invoiceSalesNet;
    /** Purchase bills net + manual ADD_STOCK cost (aligned with historical dashboard behaviour). */
    const purchaseNet = Number(purchaseInvoicesStr || 0) + Number(stockEntryCostStr || 0);
    const expenseNum = Number(expenseStr || 0);
    /** GST passes through the shop, so it is left out of margin and profit. */
    const salesExTax = invoiceSalesNet - Number(salesTaxStr);
    const marginNumerator = salesExTax - Number(costOfGoodsSoldStr);
    const periodProfit = Math.round(100 * (marginNumerator - expenseNum)) / 100;
    const grossMarginPercent =
      salesExTax !== 0 ? Math.round((10000 * marginNumerator) / salesExTax) / 100 : 0;

    const purchaseAmountByYm = new Map(
      purchaseByMonthRows.map((r) => [r.month, Number(r.purchase || 0)])
    );
    for (const row of stockCostByMonthRows) {
      const m = row.month;
      const add = Number(row.cost || 0);
      purchaseAmountByYm.set(m, (purchaseAmountByYm.get(m) ?? 0) + add);
    }
    const allYmKeys = new Set([
      ...revenueByMonth.map((r) => r.month),
      ...purchaseByMonthRows.map((r) => r.month),
      ...stockCostByMonthRows.map((r) => r.month),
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
        };
      });

    const totalPayables = Number(totalPayablesStr || 0);
    const overdueReceivables = Math.min(Number(overdueReceivablesStr || 0), totalReceivables);
    const overduePayables = Math.min(Number(overduePayablesStr || 0), totalPayables);

    return {
      filter: effectiveFilter,
      periodStart: period.kind === "range" ? period.startYmd : null,
      periodEnd: period.kind === "range" ? period.endYmd : null,
      chartSeriesKind: "monthly-bars",
      chartTrailingMonths,
      business: {
        id: business.id,
        name: business.name,
        gstin: business.gstin,
        taxType: business.tax_type,
      },
      totalRevenue: totalRevenueNet,
      totalReceivables,
      topCustomersByReceivable: topCustomersRows.map((item) => ({
        partyId: item.partyId,
        partyName: item.partyName,
        totalReceivable: Number(item.totalRevenue || 0),
      })),
      snapshotDate,
      todaySales: Number(todaySalesStr || 0),
      monthSales: invoiceSalesNet,
      totalPayables,
      overdueReceivables,
      overduePayables,
      cashAndBankBalance: Number(cashBankProxyStr || 0),
      monthProfit: periodProfit,
      salesVsPurchaseByMonth,
      topVendors: topVendorsRows.map((v) => {
        const totalPayable = Number(v.totalPayable || 0);
        const documentCount = v.documentCount ?? 0;
        return {
          partyId: v.partyId,
          partyName: v.partyName,
          totalPayable,
          documentCount,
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
          partyName: row.partyName || "",
          amount,
          mode: mapDashboardPaymentMode(row.paymentMethod),
        };
      }),
      summaryPurchase: purchaseNet,
      grossMarginPercent,
    };
  }

  private buildSettingsDto(
    business: { financial_year_start: number },
    row: BusinessSettingsRow | null,
    templateSettings: BusinessTemplateSettings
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
      selectedInvoiceTemplateVersionId: templateSettings.selectedInvoiceTemplateVersionId,
      effectiveInvoiceTemplateVersionId: templateSettings.effectiveInvoiceTemplateVersionId,
      platformDefaultInvoiceTemplateVersionId:
        templateSettings.platformDefaultInvoiceTemplateVersionId,
      invoiceTemplateOptions: templateSettings.invoiceTemplateOptions,
    };
  }

  private async getBusinessTemplateSettings(businessId: number): Promise<BusinessTemplateSettings> {
    const [businessAssignment, platformDefaultAssignment, publishedVersions] = await Promise.all([
      db.query.invoiceTemplateAssignments.findFirst({
        where: eq(invoiceTemplateAssignments.business_id, businessId),
      }),
      db.query.invoiceTemplateAssignments.findFirst({
        where: and(
          eq(invoiceTemplateAssignments.is_platform_default, true),
          isNull(invoiceTemplateAssignments.business_id)
        ),
      }),
      db.query.invoiceTemplateVersions.findMany({
        where: eq(invoiceTemplateVersions.status, "PUBLISHED"),
        with: { template: true },
        orderBy: [desc(invoiceTemplateVersions.version)],
      }),
    ]);

    const latestPlatformVersionByTemplate = new Map<
      number,
      (typeof publishedVersions)[number] & {
        template: NonNullable<(typeof publishedVersions)[number]["template"]>;
      }
    >();
    for (const version of publishedVersions) {
      if (!version.template) continue;
      if (version.template.scope !== "PLATFORM") continue;
      if (version.template.is_archived) continue;
      if (latestPlatformVersionByTemplate.has(version.template_id)) continue;
      latestPlatformVersionByTemplate.set(
        version.template_id,
        version as typeof version & { template: NonNullable<typeof version.template> }
      );
    }

    const options = await Promise.all(
      Array.from(latestPlatformVersionByTemplate.values()).map(async (version) => {
        const previewPath =
          version.preview_pdf_storage_path ?? version.transformed_html_storage_path;
        const previewUrl = previewPath ? await getSignedUrl(previewPath) : null;
        return {
          templateId: version.template_id,
          templateVersionId: version.id,
          name: version.template.name,
          slug: version.template.slug,
          previewUrl,
          updatedAt: version.template.updated_at?.getTime?.() ?? 0,
        };
      })
    );

    options.sort((a, b) => b.updatedAt - a.updatedAt);
    return {
      selectedInvoiceTemplateVersionId: businessAssignment?.template_version_id ?? null,
      effectiveInvoiceTemplateVersionId:
        businessAssignment?.template_version_id ??
        platformDefaultAssignment?.template_version_id ??
        null,
      platformDefaultInvoiceTemplateVersionId:
        platformDefaultAssignment?.template_version_id ?? null,
      invoiceTemplateOptions: options.map(({ updatedAt: _updatedAt, ...rest }) => rest),
    };
  }

  /** Effective document numbering + optional default due days (any authenticated member). */
  async getBusinessSettings(businessId: number): Promise<BusinessSettingsResponseDto> {
    const business = await this.getBusinessProfile(businessId);
    const [row, templateSettings] = await Promise.all([
      findBusinessSettings(businessId),
      this.getBusinessTemplateSettings(businessId),
    ]);
    return this.buildSettingsDto(business, row, templateSettings);
  }

  /** Partial update; OWNER only (enforced on route). Null clears override. */
  async updateBusinessSettings(
    businessId: number,
    input: UpdateBusinessSettingsInput,
    updatedBy?: number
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
    if (input.invoiceTemplateVersionId !== undefined) {
      if (input.invoiceTemplateVersionId == null) {
        await db
          .delete(invoiceTemplateAssignments)
          .where(eq(invoiceTemplateAssignments.business_id, businessId));
      } else {
        const version = await db.query.invoiceTemplateVersions.findFirst({
          where: and(
            eq(invoiceTemplateVersions.id, input.invoiceTemplateVersionId),
            eq(invoiceTemplateVersions.status, "PUBLISHED")
          ),
          with: { template: true },
        });
        if (!version || !version.template || version.template.scope !== "PLATFORM") {
          throw new ApiError(400, "Invalid platform invoice template version", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        if (version.template.is_archived) {
          throw new ApiError(400, "Cannot assign an archived invoice template", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        const existing = await db.query.invoiceTemplateAssignments.findFirst({
          where: eq(invoiceTemplateAssignments.business_id, businessId),
        });
        if (existing) {
          await db
            .update(invoiceTemplateAssignments)
            .set({
              template_version_id: input.invoiceTemplateVersionId,
              is_platform_default: false,
              updated_at: new Date(),
            })
            .where(eq(invoiceTemplateAssignments.id, existing.id));
        } else {
          await db.insert(invoiceTemplateAssignments).values({
            business_id: businessId,
            template_version_id: input.invoiceTemplateVersionId,
            is_platform_default: false,
            created_by: updatedBy ?? null,
          });
        }
      }
    }
    await upsertBusinessSettingsPatch(businessId, patch);
    return this.getBusinessSettings(businessId);
  }

  async listBankAccounts(businessId: number) {
    return businessBankAccountRepository.listByBusiness(businessId);
  }

  async createBankAccount(
    businessId: number,
    input: z.infer<typeof CreateBusinessBankAccountSchema>
  ) {
    return businessBankAccountRepository.createForBusiness(businessId, {
      label: input.label ?? null,
      account_holder_name: input.accountHolderName,
      bank_account_number: input.bankAccountNumber,
      bank_name: input.bankName,
      branch_name: input.branchName,
      ifsc_code: input.ifscCode,
      bank_city: input.bankCity,
      bank_state: input.bankState,
      is_default: input.isDefault,
      display_order: input.displayOrder,
    });
  }

  async updateBankAccount(
    businessId: number,
    accountId: number,
    input: z.infer<typeof UpdateBusinessBankAccountSchema>
  ) {
    const patch: {
      label?: string | null;
      account_holder_name?: string;
      bank_account_number?: string;
      bank_name?: string;
      branch_name?: string;
      ifsc_code?: string;
      bank_city?: string;
      bank_state?: string;
      is_default?: boolean;
      display_order?: number;
    } = {};
    if (input.label !== undefined) patch.label = input.label ?? null;
    if (input.accountHolderName !== undefined) patch.account_holder_name = input.accountHolderName;
    if (input.bankAccountNumber !== undefined) patch.bank_account_number = input.bankAccountNumber;
    if (input.bankName !== undefined) patch.bank_name = input.bankName;
    if (input.branchName !== undefined) patch.branch_name = input.branchName;
    if (input.ifscCode !== undefined) patch.ifsc_code = input.ifscCode;
    if (input.bankCity !== undefined) patch.bank_city = input.bankCity;
    if (input.bankState !== undefined) patch.bank_state = input.bankState;
    if (input.isDefault !== undefined) patch.is_default = input.isDefault;
    if (input.displayOrder !== undefined) patch.display_order = input.displayOrder;

    if (Object.keys(patch).length === 0) {
      const existing = await businessBankAccountRepository.findByIdAndBusiness(
        accountId,
        businessId
      );
      if (!existing) {
        throw new ApiError(404, "Bank account not found", { code: ErrorCode.NOT_FOUND });
      }
      return existing;
    }

    const updated = await businessBankAccountRepository.updateForBusiness(
      businessId,
      accountId,
      patch
    );
    if (!updated) {
      throw new ApiError(404, "Bank account not found", { code: ErrorCode.NOT_FOUND });
    }
    return updated;
  }

  async deleteBankAccount(businessId: number, accountId: number): Promise<boolean> {
    const deleted = await businessBankAccountRepository.deleteForBusiness(businessId, accountId);
    if (!deleted) {
      throw new ApiError(404, "Bank account not found", { code: ErrorCode.NOT_FOUND });
    }
    return true;
  }
}

export const businessService = new BusinessService();

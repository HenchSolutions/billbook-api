import { InferSelectModel } from "drizzle-orm";
import { businessBankAccounts, businesses } from "../db/schema/index.js";
import { getProfileCompletion } from "../utils/profile-completion.js";
import type { ProfileCompletionBreakdown } from "../utils/profile-completion.js";

type BusinessRow = InferSelectModel<typeof businesses>;
type BusinessBankAccountRow = InferSelectModel<typeof businessBankAccounts>;

export interface BusinessBankAccountResponseDto {
  id: number;
  businessId: number;
  label: string | null;
  accountHolderName: string;
  bankAccountNumber: string;
  bankName: string | null;
  branchName: string | null;
  ifscCode: string | null;
  bankCity: string | null;
  bankState: string | null;
  isDefault: boolean;
  displayOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

/** Staff get only the last 4 digits: enough to pick the account for a bill. */
export function toBusinessBankAccountResponseDto(
  row: BusinessBankAccountRow,
  viewerRole: string
): BusinessBankAccountResponseDto {
  return {
    id: row.id,
    businessId: row.business_id,
    label: row.label ?? null,
    accountHolderName: row.account_holder_name,
    bankAccountNumber:
      viewerRole === "OWNER"
        ? row.bank_account_number
        : row.bank_account_number.slice(-4).padStart(row.bank_account_number.length, "X"),
    bankName: row.bank_name ?? null,
    branchName: row.branch_name ?? null,
    ifscCode: row.ifsc_code ?? null,
    bankCity: row.bank_city ?? null,
    bankState: row.bank_state ?? null,
    isDefault: row.is_default,
    displayOrder: row.display_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface ProfileCompletionResponseDto {
  percentage: number;
  breakdown: ProfileCompletionBreakdown;
  canCreateInvoice: boolean;
}

export interface BusinessUserQueryResult {
  id: number;
  userId: number;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  roleGroupId: number | null;
  roleGroupName: string | null;
  isActive: boolean;
  createdAt: Date;
}

export interface BusinessProfileResponseDto {
  id: number;
  name: string;
  country: string | null;
  phone: string | null;
  businessType: string | null;
  industryType: string | null;
  registrationType: string | null;
  street: string | null;
  area: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gstin: string | null;
  pan: string | null;
  financialYearStart: number;
  extraDetails: Array<{ key: string; value: string }> | null;
  signatureUrl: string | null;
  logoUrl: string | null;
  email: string | null;
  transferModes: string[] | null;
  taxType: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
  /** Bank details for invoices — use `/business/bank-accounts` to manage. */
  bankAccounts: BusinessBankAccountResponseDto[];
  profileCompletion: ProfileCompletionResponseDto;
}

export interface BusinessUserResponseDto {
  id: number;
  userId: number;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  roleGroupId: number | null;
  roleGroupName: string | null;
  isActive: boolean;
  createdAt: Date;
}

/** GET/PUT business settings — numbering prefixes and FY configuration. */
export interface BusinessSettingsResponseDto {
  invoicePrefix: string;
  invoiceSequenceStart: number;
  saleReturnPrefix: string;
  saleReturnSequenceStart: number;
  purchaseInvoicePrefix: string;
  purchaseInvoiceSequenceStart: number;
  purchaseReturnPrefix: string;
  purchaseReturnSequenceStart: number;
  receiptPrefix: string;
  receiptSequenceStart: number;
  paymentPrefix: string;
  paymentSequenceStart: number;
  defaultDueDays: number | null;
  financialYearStartMonth: number;
  financialYearStartMonthSource: "business_settings" | "business_profile";
  businessProfileFinancialYearStart: number;
  defaultSellingPriceMarginPercent: string | null;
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
}

/** GET /business/dashboard — matches `BusinessService.getBusinessDashboard`. */
export interface BusinessDashboardResponseDto {
  /** Effective scope: default monthly; `custom` when `startDate`+`endDate` query params are used. */
  filter: "monthly" | "overall" | "custom";
  /** FINAL SALE_INVOICE − SALE_RETURN in scope (same as `monthSales`). */
  totalRevenue: number;
  /** ISO calendar dates when `filter` is `custom`; otherwise null. */
  periodStart: string | null;
  periodEnd: string | null;
  /** Chart buckets are calendar months (`salesVsPurchaseByMonth`). */
  chartSeriesKind: "monthly-bars";
  /**
   * Trailing window used for monthly/overall chart series (12 / 36). Null when `filter=custom`
   * (chart is grouped by month inside `periodStart`–`periodEnd` only).
   */
  chartTrailingMonths: number | null;
  business: {
    id: number;
    name: string;
    gstin: string | null;
    taxType: string;
  };
  totalReceivables: number;
  topCustomersByReceivable: Array<{
    partyId: number;
    partyName: string;
    totalReceivable: number;
  }>;
  snapshotDate: string;
  todaySales: number;
  /** SALE_INVOICE − SALE_RETURN (FINAL) for the selected period. */
  monthSales: number;
  totalPayables: number;
  overdueReceivables: number;
  overduePayables: number;
  cashAndBankBalance: number;
  monthProfit: number;
  salesVsPurchaseByMonth: Array<{
    month: string;
    sales: number;
    purchase: number;
  }>;
  topVendors: Array<{
    partyId: number;
    partyName: string;
    totalPayable: number;
    documentCount: number;
  }>;
  stockPulse: {
    lowStockCount: number;
    outOfStockCount: number;
    deadStockCount: number;
    fastMovingCount: number;
  };
  recentLedgerActivity: Array<{
    id: number;
    occurredAt: Date | string;
    entryType: string;
    partyName: string;
    amount: number;
    mode: string | null;
  }>;
  /** FINAL purchase bills (net of returns) + ADD_STOCK cost for the period. */
  summaryPurchase: number;
  grossMarginPercent: number;
}

export function toBusinessProfileResponseDto(
  business: BusinessRow,
  options?: {
    bankAccounts?: BusinessBankAccountResponseDto[];
    bankDetailsSatisfiedBySavedAccounts?: boolean;
  }
): BusinessProfileResponseDto {
  let extraDetails: Array<{ key: string; value: string }> | null = null;
  if (business.extra_details) {
    try {
      const parsed = JSON.parse(business.extra_details);
      extraDetails = Array.isArray(parsed) ? parsed : null;
    } catch {
      extraDetails = null;
    }
  }

  const transferModes = Array.isArray(business.transfer_modes)
    ? business.transfer_modes.filter((mode): mode is string => typeof mode === "string")
    : null;

  const profileCompletion = getProfileCompletion({
    name: business.name,
    country: business.country ?? null,
    phone: business.phone ?? null,
    street: business.street ?? null,
    area: business.area ?? null,
    city: business.city ?? null,
    state: business.state ?? null,
    pincode: business.pincode ?? null,
    gstin: business.gstin ?? null,
    pan: business.pan ?? null,
    business_type: business.business_type ?? null,
    industry_type: business.industry_type ?? null,
    registration_type: business.registration_type ?? null,
    logo_url: business.logo_url ?? null,
    email: business.email ?? null,
    signature_url: business.signature_url ?? null,
    extra_details: business.extra_details ?? null,
    transfer_modes: business.transfer_modes ?? null,
    bankDetailsSatisfiedBySavedAccounts: options?.bankDetailsSatisfiedBySavedAccounts === true,
  });

  return {
    id: business.id,
    name: business.name,
    country: business.country ?? null,
    phone: business.phone,
    businessType: business.business_type ?? null,
    industryType: business.industry_type ?? null,
    registrationType: business.registration_type ?? null,
    street: business.street ?? null,
    area: business.area ?? null,
    city: business.city,
    state: business.state,
    pincode: business.pincode ?? null,
    gstin: business.gstin,
    pan: business.pan,
    financialYearStart: business.financial_year_start,
    extraDetails,
    signatureUrl: business.signature_url ?? null,
    logoUrl: business.logo_url ?? null,
    email: business.email,
    transferModes,
    bankAccounts: options?.bankAccounts ?? [],
    taxType: business.tax_type,
    isActive: business.is_active,
    createdAt: business.created_at,
    updatedAt: business.updated_at,
    profileCompletion: {
      percentage: profileCompletion.percentage,
      breakdown: profileCompletion.breakdown,
      canCreateInvoice: profileCompletion.canCreateInvoice,
    },
  };
}

export function toBusinessUserResponseDto(bu: BusinessUserQueryResult): BusinessUserResponseDto {
  return {
    id: bu.id,
    userId: bu.userId,
    email: bu.email,
    firstName: bu.firstName,
    lastName: bu.lastName,
    role: bu.role,
    roleGroupId: bu.roleGroupId,
    roleGroupName: bu.roleGroupName,
    isActive: bu.isActive,
    createdAt: bu.createdAt,
  };
}

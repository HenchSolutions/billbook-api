import { InferSelectModel } from "drizzle-orm";
import { businesses } from "../db/schema/index.js";
import { getProfileCompletion } from "../utils/profile-completion.js";
import type { ProfileCompletionBreakdown } from "../utils/profile-completion.js";

type BusinessRow = InferSelectModel<typeof businesses>;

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
  accountHolderName: string | null;
  bankAccountNumber: string | null;
  bankName: string | null;
  branchName: string | null;
  ifscCode: string | null;
  bankCity: string | null;
  bankState: string | null;
  transferModes: string[] | null;
  taxType: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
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

export interface BusinessUserListResponseDto {
  users: BusinessUserResponseDto[];
  count: number;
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
}

/** GET /business/dashboard response (sale-side legacy sections: SALE_INVOICE / SALE_RETURN). */
export interface BusinessDashboardResponseDto {
  business: {
    id: number;
    name: string;
    gstin: string | null;
    taxType: string;
  };
  totalInvoices: number;
  totalRevenue: number;
  totalInvoicedGross: number;
  totalCredited: number;
  totalRevenueNet: number;
  totalPaid: number;
  totalPaidFromLedger: number;
  totalPaidFromInvoiceField: number;
  totalOutstanding: number;
  totalReceivables: number;
  totalAdvanceBalance: number;
  netOutstanding: number;
  totalItems: number;
  totalProducts?: number;
  totalParties: number;
  revenueByMonth: Array<{
    month: string;
    revenue: number;
    invoiceCount: number;
  }>;
  topItems: Array<{
    itemId: number;
    itemName: string;
    totalRevenue: number;
    totalQuantity: number;
  }>;
  topCustomers: Array<{
    partyId: number;
    partyName: string;
    totalRevenue: number;
    invoiceCount: number;
    totalOutstanding?: number;
  }>;
  invoiceStatusBreakdown: Array<{
    status: string | null;
    count: number;
    totalAmount: number;
  }>;
  paymentStatusBreakdown: Array<{
    status: string;
    count: number;
    totalAmount: number;
    totalPaid: number;
  }>;
  recentInvoices: Array<{
    id: number;
    invoiceNumber: string;
    invoiceDate: Date | string;
    partyName: string;
    totalAmount: number;
    paidAmount: number;
    status: string | null;
  }>;
  snapshotDate?: string;
  todaySales?: number;
  monthSales?: number;
  totalPayables?: number;
  overdueReceivables?: number;
  overduePayables?: number;
  cashAndBankBalance?: number;
  monthProfit?: number;
  salesVsPurchaseByMonth?: Array<{
    month: string;
    sales: number;
    purchase: number;
    sale?: number;
    purchases?: number;
  }>;
  topVendors?: Array<{
    partyId: number;
    partyName: string;
    totalPayable: number;
    totalAmount?: number;
    payable?: number;
    documentCount?: number;
    invoiceCount?: number;
  }>;
  stockPulse?: {
    lowStockCount: number;
    outOfStockCount: number;
    deadStockCount: number;
    fastMovingCount: number;
  };
  recentLedgerActivity?: Array<{
    id: number;
    occurredAt: Date | string;
    entryType: string;
    partyName: string;
    amount: number;
    mode: string | null;
    type?: string;
    totalAmount?: number;
  }>;
  summaryRevenue?: number;
  summaryPurchase?: number;
  summaryProfit?: number;
  grossMarginPercent?: number;
}

export function toBusinessProfileResponseDto(business: BusinessRow): BusinessProfileResponseDto {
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
    account_holder_name: business.account_holder_name ?? null,
    bank_account_number: business.bank_account_number ?? null,
    bank_name: business.bank_name ?? null,
    branch_name: business.branch_name ?? null,
    ifsc_code: business.ifsc_code ?? null,
    bank_city: business.bank_city ?? null,
    bank_state: business.bank_state ?? null,
    transfer_modes: business.transfer_modes ?? null,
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
    accountHolderName: business.account_holder_name ?? null,
    bankAccountNumber: business.bank_account_number ?? null,
    bankName: business.bank_name ?? null,
    branchName: business.branch_name ?? null,
    ifscCode: business.ifsc_code ?? null,
    bankCity: business.bank_city ?? null,
    bankState: business.bank_state ?? null,
    transferModes,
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

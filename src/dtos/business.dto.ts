import { InferSelectModel } from "drizzle-orm";
import { businesses } from "../db/schema/index.js";

// Business Response DTOs

type BusinessRow = InferSelectModel<typeof businesses>;

export interface BusinessUserQueryResult {
  id: number;
  userId: number;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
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
  // Legacy fields
  address: string | null;
  postalCode: string | null;
  email: string | null;
  taxType: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface BusinessUserResponseDto {
  id: number;
  userId: number;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  isActive: boolean;
  createdAt: Date;
}

export interface BusinessUserListResponseDto {
  users: BusinessUserResponseDto[];
  count: number;
}

export interface BusinessDashboardResponseDto {
  business: {
    id: number;
    name: string;
    gstin: string | null;
    taxType: string;
  };
  metrics: {
    totalInvoices: number;
    totalRevenue: number;
    totalPaid: number;
    totalOutstanding: number;
    totalProducts: number;
    totalParties: number;
  };
  revenueByMonth: Array<{
    month: string;
    revenue: number;
    invoiceCount: number;
  }>;
  topProducts: Array<{
    productId: number;
    productName: string;
    totalRevenue: number;
    totalQuantity: number;
  }>;
  topCustomers: Array<{
    partyId: number;
    partyName: string;
    totalRevenue: number;
    invoiceCount: number;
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
}

// Mapper functions

export function toBusinessProfileResponseDto(business: BusinessRow): BusinessProfileResponseDto {
  // Parse extraDetails from JSON string to array
  let extraDetails: Array<{ key: string; value: string }> | null = null;
  if (business.extra_details) {
    try {
      const parsed = JSON.parse(business.extra_details);
      extraDetails = Array.isArray(parsed) ? parsed : null;
    } catch {
      extraDetails = null;
    }
  }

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
    // Legacy fields
    address: business.address,
    postalCode: business.postal_code,
    email: business.email,
    taxType: business.tax_type,
    isActive: business.is_active,
    createdAt: business.created_at,
    updatedAt: business.updated_at,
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
    isActive: bu.isActive,
    createdAt: bu.createdAt,
  };
}

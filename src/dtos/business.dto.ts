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
  gstin: string | null;
  pan: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  phone: string | null;
  email: string | null;
  taxType: string;
  financialYearStart: number;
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
  return {
    id: business.id,
    name: business.name,
    gstin: business.gstin,
    pan: business.pan,
    address: business.address,
    city: business.city,
    state: business.state,
    postalCode: business.postal_code,
    phone: business.phone,
    email: business.email,
    taxType: business.tax_type,
    financialYearStart: business.financial_year_start,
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

import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { moneySum } from "../../utils/money.js";
import { BusinessProfileSchema } from "../../utils/validation.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { businessRepository } from "./repository.js";

export class BusinessService {
  async getBusinessProfile(businessId: number) {
    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    return business;
  }

  async updateBusinessProfile(businessId: number, updates: z.infer<typeof BusinessProfileSchema>) {
    const business = await this.getBusinessProfile(businessId);

    const updated = await businessRepository.update(businessId, {
      name: updates.name ?? business.name,
      gstin: updates.gstin ?? business.gstin,
      pan: updates.pan ?? business.pan,
      address: updates.address ?? business.address,
      city: updates.city ?? business.city,
      state: updates.state ?? business.state,
      postal_code: updates.postalCode ?? business.postal_code,
      phone: updates.phone ?? business.phone,
      email: updates.email ?? business.email,
      tax_type: updates.taxType ?? business.tax_type,
      financial_year_start: updates.financialYearStart ?? business.financial_year_start,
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

  async getBusinessDashboard(businessId: number) {
    const business = await this.getBusinessProfile(businessId);

    // Fetch all dashboard data in parallel
    const [
      metrics,
      revenueByMonth,
      topProducts,
      topCustomers,
      statusBreakdown,
      paymentStatus,
      recentInvoices,
      partyLedgers,
    ] = await Promise.all([
      businessRepository.getBusinessMetrics(businessId),
      businessRepository.getRevenueByMonth(businessId, 12),
      businessRepository.getTopProducts(businessId, 5),
      businessRepository.getTopCustomers(businessId, 5),
      businessRepository.getInvoiceStatusBreakdown(businessId),
      businessRepository.getPaymentStatusBreakdown(businessId),
      businessRepository.getRecentInvoices(businessId, 10),
      partyLedgerService.getAllPartyLedgerSummaries(businessId),
    ]);

    // Calculate true outstanding from party ledgers (includes opening balance & credit notes)
    const totalOutstanding = Number(moneySum(partyLedgers.map((p) => p.outstanding)));

    return {
      business: {
        id: business.id,
        name: business.name,
        gstin: business.gstin,
        taxType: business.tax_type,
      },
      totalInvoices: Number(metrics.invoices?.totalInvoices || 0),
      totalRevenue: Number(metrics.invoices?.totalAmount || 0),
      totalPaid: Number(metrics.invoices?.totalPaid || 0),
      totalOutstanding,
      totalProducts: Number(metrics.products?.totalProducts || 0),
      totalParties: Number(metrics.parties?.totalParties || 0),
      revenueByMonth: revenueByMonth.map((item) => ({
        month: item.month,
        revenue: Number(item.revenue || 0),
        invoiceCount: Number(item.invoiceCount || 0),
      })),
      topProducts: topProducts.map((item) => ({
        productId: item.productId,
        productName: item.productName,
        totalRevenue: Number(item.totalRevenue || 0),
        totalQuantity: Number(item.totalQuantity || 0),
      })),
      topCustomers: topCustomers.map((item) => ({
        partyId: item.partyId,
        partyName: item.partyName,
        totalRevenue: Number(item.totalRevenue || 0),
        invoiceCount: Number(item.invoiceCount || 0),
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
    };
  }
}

export const businessService = new BusinessService();

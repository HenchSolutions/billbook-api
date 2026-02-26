import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { BusinessProfileSchema } from "../../utils/validation.js";
import { businessRepository } from "./repository.js";

export class BusinessService {
  async getBusinessProfile(businessId: number) {
    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    return business;
  }

  async updateBusinessProfile(businessId: number, updates: z.infer<typeof BusinessProfileSchema>) {
    const business = await this.getBusinessProfile(businessId);

    // Serialize extraDetails array to JSON string if provided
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
      // Legacy fields
      address: updates.address ?? business.address,
      postal_code: updates.postalCode ?? business.postal_code,
      email: updates.email ?? business.email,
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

  async getBusinessDashboard(businessId: number) {
    const business = await this.getBusinessProfile(businessId);

    // Fetch all dashboard data in parallel
    const [
      metrics,
      revenueByMonthInvoices,
      revenueByMonthCredits,
      topProducts,
      topCustomers,
      statusBreakdown,
      paymentStatus,
      recentInvoices,
      ledgerAgg,
      totalPaidFromLedger,
      netRevenueTotals,
    ] = await Promise.all([
      businessRepository.getBusinessMetrics(businessId),
      businessRepository.getRevenueByMonth(businessId, 12),
      businessRepository.getCreditNotesByMonth(businessId, 12),
      businessRepository.getTopProducts(businessId, 5),
      businessRepository.getTopCustomers(businessId, 5),
      businessRepository.getInvoiceStatusBreakdown(businessId),
      businessRepository.getPaymentStatusBreakdown(businessId),
      businessRepository.getRecentInvoices(businessId, 10),
      businessRepository.getLedgerBalanceAggregates(businessId),
      businessRepository.getTotalPaidFromLedger(businessId),
      businessRepository.getNetRevenueTotals(businessId),
    ]);

    // Merge invoice revenue + credit note reductions by month.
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

    return {
      business: {
        id: business.id,
        name: business.name,
        gstin: business.gstin,
        taxType: business.tax_type,
      },
      totalInvoices: Number(metrics.invoices?.totalInvoices || 0),
      // Revenue = FINAL invoices only, reduced by FINAL credit notes.
      totalRevenue: totalRevenueNet,
      totalInvoicedGross,
      totalCredited,
      totalRevenueNet: totalRevenueNet,
      // Paid = ledger PAYMENT credits linked to invoices.
      totalPaid,
      totalPaidFromLedger: totalPaid,
      totalPaidFromInvoiceField,
      // Outstanding = ledger-driven net (receivables - advances).
      totalOutstanding: netOutstanding,
      totalReceivables,
      totalAdvanceBalance,
      netOutstanding,
      totalProducts: Number(metrics.products?.totalProducts || 0),
      totalParties: Number(metrics.parties?.totalParties || 0),
      revenueByMonth,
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

import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants";
import { BusinessProfileSchema } from "../../utils/validation";
import { businessRepository } from "./repository";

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

    const metrics = await businessRepository.getBusinessMetrics(businessId);

    return {
      business: {
        id: business.id,
        name: business.name,
        gstin: business.gstin,
        taxType: business.tax_type,
      },
      metrics: {
        totalInvoices: Number(metrics.invoices?.totalInvoices || 0),
        totalAmount: Number(metrics.invoices?.totalAmount || 0),
        totalProducts: Number(metrics.products?.totalProducts || 0),
        totalParties: Number(metrics.parties?.totalParties || 0),
      },
    };
  }
}

export const businessService = new BusinessService();

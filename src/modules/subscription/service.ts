import { ApiError, ErrorCode } from "../../constants/index.js";
import type { PlanListResponseDto, SubscriptionResponseDto } from "../../dtos/index.js";
import { toPlanResponseDto, toSubscriptionResponseDto } from "../../dtos/index.js";
import { subscriptionRepository } from "./repository.js";

export class SubscriptionService {
  async getAvailablePlans(): Promise<PlanListResponseDto> {
    const planRows = await subscriptionRepository.getPlans();
    return {
      plans: planRows.map(toPlanResponseDto),
      count: planRows.length,
    };
  }

  async getBusinessSubscription(businessId: number): Promise<SubscriptionResponseDto> {
    const subscription = await subscriptionRepository.getSubscriptionByBusiness(businessId);

    if (!subscription) {
      throw new ApiError(404, "No active subscription found for this business", {
        code: ErrorCode.NOT_FOUND,
        details: { businessId },
      });
    }

    return toSubscriptionResponseDto(subscription);
  }

  async getBusinessSubscriptionWithPlan(businessId: number) {
    const subscription = await subscriptionRepository.getSubscriptionByBusiness(businessId);

    if (!subscription) {
      throw new ApiError(404, "No active subscription found for this business", {
        code: ErrorCode.NOT_FOUND,
        details: { businessId },
      });
    }

    const plan = await subscriptionRepository.getPlanById(subscription.plan_id);
    if (!plan) {
      throw new ApiError(404, "Plan not found for subscription", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    return {
      subscription: toSubscriptionResponseDto(subscription),
      plan: toPlanResponseDto(plan),
    };
  }

  async createSubscription(businessId: number, planId: number): Promise<SubscriptionResponseDto> {
    // Check if plan exists
    const plan = await subscriptionRepository.getPlanById(planId);
    if (!plan) {
      throw new ApiError(404, "Subscription plan not found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    // Check if business already has an active subscription
    const existing = await subscriptionRepository.getSubscriptionByBusiness(businessId);
    if (existing && existing.status === "ACTIVE") {
      throw new ApiError(409, "Business already has an active subscription", {
        code: ErrorCode.CONFLICT,
      });
    }

    const now = new Date();
    const periodEnd = new Date(now);
    periodEnd.setMonth(periodEnd.getMonth() + 1);

    const subscription = await subscriptionRepository.createSubscription({
      businessId,
      planId,
      status: "ACTIVE",
      startDate: now,
      endDate: periodEnd,
    });

    return toSubscriptionResponseDto(subscription);
  }

  async checkInvoiceLimit(businessId: number): Promise<boolean> {
    const subscription = await subscriptionRepository.getSubscriptionByBusiness(businessId);

    if (!subscription) {
      throw new ApiError(404, "No active subscription found", {
        code: ErrorCode.NOT_FOUND,
      });
    }

    // Get the plan's invoice limit
    const plan = await subscriptionRepository.getPlanById(subscription.plan_id);
    if (!plan) return true; // If plan not found, allow

    // Unlimited
    if (plan.invoice_limit === -1) return true;

    return (subscription.invoices_this_month ?? 0) < plan.invoice_limit;
  }

  async checkUserLimit(businessId: number): Promise<boolean> {
    const subscription = await subscriptionRepository.getSubscriptionByBusiness(businessId);
    if (!subscription) return true;

    const plan = await subscriptionRepository.getPlanById(subscription.plan_id);
    if (!plan) return true;

    if (plan.user_limit === -1) return true;

    return (subscription.users_count ?? 0) < plan.user_limit;
  }
}

export const subscriptionService = new SubscriptionService();

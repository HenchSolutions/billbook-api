import { InferSelectModel } from "drizzle-orm";
import { plans, subscriptions } from "../db/schema/index.js";

// Subscription Response DTOs

type PlanRow = InferSelectModel<typeof plans>;
type SubscriptionRow = InferSelectModel<typeof subscriptions>;

export interface PlanResponseDto {
  id: number;
  name: string;
  description: string | null;
  price: string;
  currency: string;
  invoiceLimit: number;
  userLimit: number;
  storageLimitGb: number;
  isActive: boolean;
  createdAt: Date;
}

export interface SubscriptionResponseDto {
  id: number;
  planId: number;
  status: string;
  startDate: Date;
  endDate: Date | null;
  invoicesThisMonth: number | null;
  usersCount: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SubscriptionDetailResponseDto {
  subscription: SubscriptionResponseDto;
  plan: PlanResponseDto;
}

export interface PlanListResponseDto {
  plans: PlanResponseDto[];
  count: number;
}

// Mapper functions

export function toPlanResponseDto(plan: PlanRow): PlanResponseDto {
  return {
    id: plan.id,
    name: plan.name,
    description: plan.description,
    price: plan.price,
    currency: plan.currency,
    invoiceLimit: plan.invoice_limit,
    userLimit: plan.user_limit,
    storageLimitGb: plan.storage_limit_gb,
    isActive: plan.is_active,
    createdAt: plan.created_at,
  };
}

export function toSubscriptionResponseDto(sub: SubscriptionRow): SubscriptionResponseDto {
  return {
    id: sub.id,
    planId: sub.plan_id,
    status: sub.status,
    startDate: sub.start_date,
    endDate: sub.end_date,
    invoicesThisMonth: sub.invoices_this_month,
    usersCount: sub.users_count,
    createdAt: sub.created_at,
    updatedAt: sub.updated_at,
  };
}

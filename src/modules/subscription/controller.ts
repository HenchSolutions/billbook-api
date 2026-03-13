import { Request, Response } from "express";
import { getBusinessId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { CreateSubscriptionSchema } from "../../utils/validation/index.js";
import { subscriptionService } from "./service.js";

export class SubscriptionController {
  async getPlans(_req: Request, res: Response) {
    const result = await subscriptionService.getAvailablePlans();
    return ResponseHelper.success(res, result, "Plans retrieved successfully");
  }

  async getSubscription(req: Request, res: Response) {
    const result = await subscriptionService.getBusinessSubscriptionWithPlan(getBusinessId(req));
    return ResponseHelper.success(res, result, "Subscription retrieved successfully");
  }

  async createSubscription(req: Request, res: Response) {
    const validated = CreateSubscriptionSchema.parse(req.body);

    const subscription = await subscriptionService.createSubscription(
      getBusinessId(req),
      validated.planId
    );
    return ResponseHelper.created(res, subscription, "Subscription created successfully");
  }
}

export const subscriptionController = new SubscriptionController();

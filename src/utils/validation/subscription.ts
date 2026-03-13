import { z } from "zod";

export const CreateSubscriptionSchema = z.object({
  planId: z.number().int().positive("planId is required and must be a positive integer"),
});

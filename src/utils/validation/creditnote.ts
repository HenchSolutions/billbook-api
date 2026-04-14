import { z } from "zod";
import { positiveMoneyString } from "./common.js";

export const CreditNoteSchema = z.object({
  invoiceId: z.number().int().positive(),
  amount: positiveMoneyString("amount").refine((v) => parseFloat(v) > 0, {
    message: 'Amount must be a positive decimal string (e.g. "500.00")',
  }),
  reason: z.string().optional(),
});

export const SetCreditNoteAllocationsSchema = z.object({
  allocations: z.array(
    z.object({
      invoiceId: z.number().int().positive(),
      amount: positiveMoneyString("amount"),
    })
  ),
});

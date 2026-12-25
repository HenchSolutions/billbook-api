import { z } from "zod";
import { OUTBOUND_PAYMENT_CATEGORIES, PAYMENT_METHODS } from "../../constants/enums.js";
import { positiveMoneyString } from "./common.js";

export const CreateOutboundPaymentSchema = z
  .object({
    category: z.enum(OUTBOUND_PAYMENT_CATEGORIES),
    amount: positiveMoneyString("amount").refine((v) => parseFloat(v) > 0, {
      message: "Amount must be greater than zero",
    }),
    paymentMethod: z.enum(PAYMENT_METHODS),
    referenceNumber: z.string().optional(),
    notes: z.string().optional(),
    /** Required for SALE_RETURN_REFUND and PARTY_PAYMENT */
    partyId: z.number().int().positive().optional(),
    /** Required for SALE_RETURN_REFUND. Optional for PARTY_PAYMENT when settling a PURCHASE_INVOICE (partial payments allowed). */
    invoiceId: z.number().int().positive().optional(),
    /** Required for EXPENSE (counterparty label) */
    payeeName: z.string().trim().min(1).max(200).optional(),
    expenseCategory: z.string().max(80).optional(),
    paidAt: z.string().datetime().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.category === "SALE_RETURN_REFUND") {
      if (!data.partyId)
        ctx.addIssue({ code: "custom", message: "partyId required for sale return refund" });
      if (!data.invoiceId)
        ctx.addIssue({ code: "custom", message: "invoiceId required for sale return refund" });
    }
    if (data.category === "PARTY_PAYMENT" && !data.partyId) {
      ctx.addIssue({ code: "custom", message: "partyId required for party payment" });
    }
    if (data.category === "EXPENSE" && !data.payeeName?.trim()) {
      ctx.addIssue({ code: "custom", message: "payeeName required for expense" });
    }
  });

export const ListOutboundPaymentsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/).transform(Number).prefault("1"),
  pageSize: z.string().regex(/^\d+$/).transform(Number).prefault("20"),
  category: z.enum(OUTBOUND_PAYMENT_CATEGORIES).optional(),
  partyId: z.string().regex(/^\d+$/).transform(Number).optional(),
});

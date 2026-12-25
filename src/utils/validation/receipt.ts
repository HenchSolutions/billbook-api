import { z } from "zod";
import { PAYMENT_METHODS } from "../../constants/index.js";
import { positiveMoneyString } from "./common.js";

export const ReceiptAllocationItemSchema = z.object({
  invoiceId: z.number().int().positive(),
  amount: positiveMoneyString("amount"),
});

export const CreateReceiptSchema = z.object({
  partyId: z.number().int().positive(),
  totalAmount: positiveMoneyString("totalAmount").refine((v) => parseFloat(v) > 0, {
    message: "totalAmount must be greater than zero",
  }),
  paymentMethod: z.enum(PAYMENT_METHODS),
  referenceNumber: z.string().optional(),
  notes: z.string().optional(),
  receivedAt: z.string().datetime().optional(),
  allocations: z.array(ReceiptAllocationItemSchema).optional(),
  openingBalanceSettlementAmount: positiveMoneyString("openingBalanceSettlementAmount").optional(),
});

export const SetReceiptAllocationsSchema = z.object({
  allocations: z.array(ReceiptAllocationItemSchema),
  openingBalanceSettlementAmount: positiveMoneyString("openingBalanceSettlementAmount").optional(),
});

export const ListReceiptsQuerySchema = z.object({
  page: z.string().regex(/^\d+$/).transform(Number).prefault("1"),
  pageSize: z.string().regex(/^\d+$/).transform(Number).prefault("20"),
  partyId: z.string().regex(/^\d+$/).transform(Number).optional(),
});

import { z } from "zod";
import { positiveMoneyString } from "./common.js";

const prefixField = z.union([z.string().max(20), z.null()]).optional();
const seqField = z.union([z.number().int().min(1).max(999_999), z.null()]).optional();

/** Partial update: at least one field required. Null or "" prefix clears override. */
export const UpdateBusinessSettingsSchema = z
  .object({
    invoicePrefix: prefixField,
    invoiceSequenceStart: seqField,
    saleReturnPrefix: prefixField,
    saleReturnSequenceStart: seqField,
    purchaseInvoicePrefix: prefixField,
    purchaseInvoiceSequenceStart: seqField,
    purchaseReturnPrefix: prefixField,
    purchaseReturnSequenceStart: seqField,
    receiptPrefix: prefixField,
    receiptSequenceStart: seqField,
    paymentPrefix: prefixField,
    paymentSequenceStart: seqField,
    defaultDueDays: z.union([z.number().int().min(0).max(366), z.null()]).optional(),
    /** Purchase bills: default % markup on unit cost → line selling price when `sellingPrice` is omitted. Null clears. */
    defaultSellingPriceMarginPercent: z
      .union([positiveMoneyString("defaultSellingPriceMarginPercent"), z.null()])
      .optional(),
    financialYearStartMonth: z.union([z.number().int().min(1).max(12), z.null()]).optional(),
    invoiceTemplateVersionId: z.union([z.number().int().min(1), z.null()]).optional(),
  })
  .strict()
  .refine((obj) => Object.keys(obj).length > 0, {
    message: "At least one setting field is required",
  });

export type UpdateBusinessSettingsInput = z.output<typeof UpdateBusinessSettingsSchema>;

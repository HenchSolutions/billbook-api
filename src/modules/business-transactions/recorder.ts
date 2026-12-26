import { and, eq } from "drizzle-orm";
import type { BusinessTransactionKind, PartyLedgerEntryType } from "../../constants/index.js";
import { businessTransactions, invoices, payments, receipts } from "../../db/schema/index.js";
import type { DrizzleTx } from "../../utils/base-repository.js";
import { toMoneyString } from "../../utils/money.js";

function mapInvoiceTypeToKind(invoiceType: string | null | undefined): BusinessTransactionKind {
  switch (invoiceType) {
    case "SALE_INVOICE":
      return "SALE_INVOICE";
    case "PURCHASE_INVOICE":
      return "PURCHASE_INVOICE";
    case "SALE_RETURN":
      return "SALE_RETURN";
    case "PURCHASE_RETURN":
      return "PURCHASE_RETURN";
    default:
      return "INVOICE_OTHER";
  }
}

/**
 * Inserts one `business_transactions` row for a party ledger line (same DB transaction).
 */
export async function recordBusinessTransactionForLedgerEntry(
  tx: DrizzleTx,
  params: {
    partyLedgerEntryId: number;
    businessId: number;
    partyId: number;
    entryType: PartyLedgerEntryType;
    referenceType: string | null;
    referenceId: number | null;
    debitAmount: string | null;
    creditAmount: string | null;
    createdAt: Date;
  }
): Promise<void> {
  const amount = toMoneyString(params.debitAmount ?? params.creditAmount ?? "0");

  let kind: BusinessTransactionKind;
  let invoiceType: string | null = null;
  let invoiceNumber: string | null = null;
  let paymentCategory: string | null = null;
  let paymentMethod: string | null = null;
  let referenceNumber: string | null = null;
  let notes: string | null = null;
  let payeeName: string | null = null;
  let expenseCategory: string | null = null;

  if (params.entryType === "OPENING_BALANCE") {
    kind =
      params.referenceType === "PARTY_OPENING_ADJUSTMENT"
        ? "OPENING_BALANCE_ADJUSTMENT"
        : "OPENING_BALANCE";
  } else if (params.entryType === "INVOICE") {
    if (params.referenceType === "INVOICE" && params.referenceId != null) {
      const [inv] = await tx
        .select({
          invoice_type: invoices.invoice_type,
          invoice_number: invoices.invoice_number,
        })
        .from(invoices)
        .where(
          and(eq(invoices.id, params.referenceId), eq(invoices.business_id, params.businessId))
        )
        .limit(1);
      invoiceType = inv?.invoice_type ?? null;
      invoiceNumber = inv?.invoice_number ?? null;
      kind = mapInvoiceTypeToKind(invoiceType);
    } else {
      kind = "PAYMENT_OTHER";
    }
  } else if (params.entryType === "PAYMENT") {
    if (
      params.referenceType === "RECEIPT_VOID" ||
      params.referenceType === "OUTBOUND_PAYMENT_VOID"
    ) {
      kind = "PAYMENT_CANCELLED";
    } else if (params.referenceType === "RECEIPT" && params.referenceId != null) {
      const [r] = await tx
        .select({
          payment_method: receipts.payment_method,
          reference_number: receipts.reference_number,
          notes: receipts.notes,
        })
        .from(receipts)
        .where(
          and(eq(receipts.id, params.referenceId), eq(receipts.business_id, params.businessId))
        )
        .limit(1);
      kind = "RECEIPT";
      paymentMethod = r?.payment_method ?? null;
      referenceNumber = r?.reference_number ?? null;
      notes = r?.notes ?? null;
    } else if (params.referenceType === "OUTBOUND_PAYMENT" && params.referenceId != null) {
      const [p] = await tx
        .select({
          payment_category: payments.payment_category,
          payment_method: payments.payment_method,
          reference_number: payments.reference_number,
          notes: payments.notes,
          payee_name: payments.payee_name,
          expense_category: payments.expense_category,
        })
        .from(payments)
        .where(
          and(eq(payments.id, params.referenceId), eq(payments.business_id, params.businessId))
        )
        .limit(1);
      kind = "OUTBOUND_PAYMENT";
      paymentCategory = p?.payment_category ?? null;
      paymentMethod = p?.payment_method ?? null;
      referenceNumber = p?.reference_number ?? null;
      notes = p?.notes ?? null;
      payeeName = p?.payee_name ?? null;
      expenseCategory = p?.expense_category ?? null;
    } else {
      kind = "INVOICE_OTHER";
    }
  } else if (params.entryType === "CREDIT_NOTE") {
    kind = "CREDIT_NOTE";
  } else {
    kind = "PAYMENT_OTHER";
  }

  await tx.insert(businessTransactions).values({
    business_id: params.businessId,
    party_id: params.partyId,
    kind,
    amount,
    reference_type: params.referenceType,
    reference_id: params.referenceId,
    invoice_type: invoiceType,
    invoice_number: invoiceNumber,
    payment_category: paymentCategory,
    payment_method: paymentMethod,
    reference_number: referenceNumber,
    notes,
    payee_name: payeeName,
    expense_category: expenseCategory,
    party_ledger_entry_id: params.partyLedgerEntryId,
    created_at: params.createdAt,
  });
}

/** Expense outbound payments have no party ledger row; record here only. */
export async function recordBusinessTransactionForExpensePayment(
  tx: DrizzleTx,
  params: {
    businessId: number;
    paymentId: number;
    amount: string;
    paymentMethod: string;
    referenceNumber: string | null | undefined;
    notes: string | null | undefined;
    payeeName: string;
    expenseCategory: string | null | undefined;
    createdAt: Date;
    cancelled?: boolean;
  }
): Promise<void> {
  await tx.insert(businessTransactions).values({
    business_id: params.businessId,
    party_id: null,
    kind: params.cancelled ? "PAYMENT_CANCELLED" : "EXPENSE",
    amount: toMoneyString(params.amount),
    reference_type: params.cancelled ? "OUTBOUND_PAYMENT_VOID" : "OUTBOUND_PAYMENT",
    reference_id: params.paymentId,
    invoice_type: null,
    invoice_number: null,
    payment_category: "EXPENSE",
    payment_method: params.paymentMethod,
    reference_number: params.referenceNumber ?? null,
    notes: params.notes ?? null,
    payee_name: params.payeeName,
    expense_category: params.expenseCategory ?? null,
    party_ledger_entry_id: null,
    created_at: params.createdAt,
  });
}

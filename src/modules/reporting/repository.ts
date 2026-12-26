import { and, desc, eq, gte, isNotNull, isNull, lte, sql } from "drizzle-orm";
import type { InvoiceType } from "../../constants/enums.js";
import {
  INVOICE_STATUS_FINAL,
  INVOICE_TYPE_PURCHASE_INVOICE,
  INVOICE_TYPE_PURCHASE_RETURN,
  INVOICE_TYPE_SALE_INVOICE,
  INVOICE_TYPE_SALE_RETURN,
} from "../../constants/invoice.js";
import { db } from "../../db/client.js";
import {
  creditNotes,
  invoices,
  parties,
  payments,
  receiptAllocations,
  receipts,
} from "../../db/schema/index.js";

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function netOfReturns(invoiceType: InvoiceType, returnType: InvoiceType) {
  return sql<string>`coalesce(sum(case
    when ${invoices.invoice_type} = ${invoiceType} then cast(${invoices.total_amount} as numeric)
    when ${invoices.invoice_type} = ${returnType} then -cast(${invoices.total_amount} as numeric)
    else 0 end), 0)::text`;
}

export class ReportingRepository {
  /**
   * Receipt register: money received from parties (`receipts`), ordered by `received_at` desc.
   */
  async getReceiptRegister(businessId: number, startDate: Date, endDate: Date, limit: number) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    return db
      .select({
        id: receipts.id,
        receiptNumber: receipts.receipt_number,
        financialYear: receipts.financial_year,
        partyId: receipts.party_id,
        partyName: parties.name,
        partyType: parties.type,
        totalAmount: receipts.total_amount,
        paymentMethod: receipts.payment_method,
        referenceNumber: receipts.reference_number,
        notes: receipts.notes,
        receivedAt: receipts.received_at,
        createdAt: receipts.created_at,
        openingBalanceSettlementAmount: receipts.opening_balance_settlement_amount,
        /** Invoice rows only; composed with opening in `receiptTaggedDisplayAmounts` (see `receipt-totals.ts`). */
        invoiceAllocatedAmount: sql<string>`COALESCE((
          SELECT SUM(CAST(${receiptAllocations.amount} AS numeric))
          FROM ${receiptAllocations}
          WHERE ${receiptAllocations.receipt_id} = ${receipts.id}
        ), 0)::text`.as("invoice_allocated_amount"),
      })
      .from(receipts)
      .innerJoin(parties, eq(receipts.party_id, parties.id))
      .where(
        and(
          eq(receipts.business_id, businessId),
          isNull(receipts.cancelled_at),
          gte(receipts.received_at, start),
          lte(receipts.received_at, end)
        )
      )
      .orderBy(desc(receipts.received_at))
      .limit(limit);
  }

  /**
   * Invoice register: FINAL, non-deleted invoices in `invoice_date` range (aligned with dashboard / KPI totals).
   */
  async getInvoiceRegister(
    businessId: number,
    startDate: Date,
    endDate: Date,
    limit: number,
    invoiceType?: InvoiceType
  ) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);
    const whereClauses = [
      eq(invoices.business_id, businessId),
      eq(invoices.is_deleted, false),
      eq(invoices.status, INVOICE_STATUS_FINAL),
      gte(invoices.invoice_date, start),
      lte(invoices.invoice_date, end),
      ...(invoiceType ? [eq(invoices.invoice_type, invoiceType)] : []),
    ];

    return db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoice_number,
        financialYear: invoices.financial_year,
        invoiceType: invoices.invoice_type,
        partyId: invoices.party_id,
        partyCode: invoices.party_code,
        partyName: parties.name,
        partyType: parties.type,
        invoiceDate: invoices.invoice_date,
        dueDate: invoices.due_date,
        status: invoices.status,
        subTotal: invoices.sub_total,
        cgstAmount: invoices.cgst_amount,
        sgstAmount: invoices.sgst_amount,
        igstAmount: invoices.igst_amount,
        totalTax: invoices.total_tax,
        totalAmount: invoices.total_amount,
        paidAmount: invoices.paid_amount,
        originalBillNumber: invoices.original_bill_number,
        partyConsigneeId: invoices.party_consignee_id,
        consigneeName: invoices.consignee_name,
        consigneePhone: invoices.consignee_phone,
        consigneeEmail: invoices.consignee_email,
        consigneeAddress: invoices.consignee_address,
        consigneeCity: invoices.consignee_city,
        consigneeState: invoices.consignee_state,
        consigneePostalCode: invoices.consignee_postal_code,
        createdAt: invoices.created_at,
      })
      .from(invoices)
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(and(...whereClauses))
      .orderBy(desc(invoices.invoice_date), desc(invoices.id))
      .limit(limit);
  }

  /**
   * Payout register: outbound `payments` rows (`payment_category` set — vouchers / expenses).
   */
  async getPayoutRegister(businessId: number, startDate: Date, endDate: Date, limit: number) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    return db
      .select({
        id: payments.id,
        paymentNumber: payments.payment_number,
        financialYear: payments.financial_year,
        paymentCategory: payments.payment_category,
        amount: payments.amount,
        paymentMethod: payments.payment_method,
        referenceNumber: payments.reference_number,
        notes: payments.notes,
        partyId: payments.party_id,
        partyName: parties.name,
        invoiceId: payments.invoice_id,
        payeeName: payments.payee_name,
        expenseCategory: payments.expense_category,
        paidAt: payments.paid_at,
        createdAt: payments.created_at,
      })
      .from(payments)
      .leftJoin(parties, eq(payments.party_id, parties.id))
      .where(
        and(
          eq(payments.business_id, businessId),
          isNotNull(payments.payment_category),
          isNull(payments.cancelled_at),
          gte(payments.paid_at, start),
          lte(payments.paid_at, end)
        )
      )
      .orderBy(desc(payments.paid_at), desc(payments.id))
      .limit(limit);
  }

  async getDashboardReceiptTotals(
    businessId: number,
    startDate: Date | null,
    endDate: Date | null
  ) {
    const dateFilter =
      startDate && endDate
        ? [
            gte(receipts.received_at, startOfDay(startDate)),
            lte(receipts.received_at, endOfDay(endDate)),
          ]
        : [];

    const rows = await db
      .select({
        count: sql<number>`count(*)::int`,
        totalAmount: sql<string>`coalesce(sum(cast(${receipts.total_amount} as numeric)), 0)::text`,
      })
      .from(receipts)
      .where(
        and(eq(receipts.business_id, businessId), isNull(receipts.cancelled_at), ...dateFilter)
      );

    return {
      count: Number(rows[0]?.count ?? 0),
      totalAmount: rows[0]?.totalAmount ?? "0",
    };
  }

  async getDashboardInvoiceTotals(
    businessId: number,
    startDate: Date | null,
    endDate: Date | null
  ) {
    const dateFilter =
      startDate && endDate
        ? [
            gte(invoices.invoice_date, startOfDay(startDate)),
            lte(invoices.invoice_date, endOfDay(endDate)),
          ]
        : [];

    const rows = await db
      .select({
        count: sql<number>`count(*)::int`,
        totalAmount: sql<string>`coalesce(sum(cast(${invoices.total_amount} as numeric)), 0)::text`,
        salesAmount: netOfReturns(INVOICE_TYPE_SALE_INVOICE, INVOICE_TYPE_SALE_RETURN),
        purchaseAmount: netOfReturns(INVOICE_TYPE_PURCHASE_INVOICE, INVOICE_TYPE_PURCHASE_RETURN),
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          ...dateFilter
        )
      );

    return {
      count: Number(rows[0]?.count ?? 0),
      totalAmount: rows[0]?.totalAmount ?? "0",
      salesAmount: rows[0]?.salesAmount ?? "0",
      purchaseAmount: rows[0]?.purchaseAmount ?? "0",
    };
  }

  /**
   * Open receivable lines for aging: FINAL sale invoices dated up to `asOf` with a balance due.
   * Sale returns are owed to the customer, so they are not receivables.
   */
  async getReceivablesAgingLines(businessId: number, asOf: Date) {
    return db
      .select({
        id: invoices.id,
        invoiceNumber: invoices.invoice_number,
        invoiceType: invoices.invoice_type,
        partyId: invoices.party_id,
        partyCode: invoices.party_code,
        partyName: parties.name,
        invoiceDate: invoices.invoice_date,
        dueDate: invoices.due_date,
        totalAmount: invoices.total_amount,
        paidAmount: invoices.paid_amount,
      })
      .from(invoices)
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.invoice_type, INVOICE_TYPE_SALE_INVOICE),
          lte(invoices.invoice_date, endOfDay(asOf)),
          sql`(cast(${invoices.total_amount} as numeric) - cast(coalesce(${invoices.paid_amount}, 0) as numeric)) > 0.005`
        )
      )
      .orderBy(desc(invoices.invoice_date), desc(invoices.id));
  }

  /**
   * Credit notes in `created_at` range (non-deleted).
   */
  async getCreditNoteRegister(businessId: number, startDate: Date, endDate: Date, limit: number) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    return db
      .select({
        id: creditNotes.id,
        creditNoteNumber: creditNotes.credit_note_number,
        amount: creditNotes.amount,
        reason: creditNotes.reason,
        status: creditNotes.status,
        affectsInventory: creditNotes.affects_inventory,
        invoiceId: creditNotes.invoice_id,
        invoiceNumber: invoices.invoice_number,
        partyId: invoices.party_id,
        partyName: parties.name,
        partyCode: invoices.party_code,
        createdAt: creditNotes.created_at,
      })
      .from(creditNotes)
      .innerJoin(invoices, eq(creditNotes.invoice_id, invoices.id))
      .innerJoin(parties, eq(invoices.party_id, parties.id))
      .where(
        and(
          eq(creditNotes.business_id, businessId),
          eq(creditNotes.is_deleted, false),
          gte(creditNotes.created_at, start),
          lte(creditNotes.created_at, end)
        )
      )
      .orderBy(desc(creditNotes.created_at), desc(creditNotes.id))
      .limit(limit);
  }

  async getDashboardPayoutTotals(businessId: number, startDate: Date | null, endDate: Date | null) {
    const dateFilter =
      startDate && endDate
        ? [gte(payments.paid_at, startOfDay(startDate)), lte(payments.paid_at, endOfDay(endDate))]
        : [];

    const rows = await db
      .select({
        count: sql<number>`count(*)::int`,
        totalAmount: sql<string>`coalesce(sum(cast(${payments.amount} as numeric)), 0)::text`,
      })
      .from(payments)
      .where(
        and(
          eq(payments.business_id, businessId),
          isNotNull(payments.payment_category),
          isNull(payments.cancelled_at),
          ...dateFilter
        )
      );

    return {
      count: Number(rows[0]?.count ?? 0),
      totalAmount: rows[0]?.totalAmount ?? "0",
    };
  }
}

export const reportingRepository = new ReportingRepository();

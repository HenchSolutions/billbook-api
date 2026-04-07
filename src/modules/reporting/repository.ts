import { and, desc, eq, gte, isNotNull, lte, sql } from "drizzle-orm";
import { INVOICE_STATUS_FINAL } from "../../constants/invoice.js";
import { db } from "../../db/client.js";
import {
  businessTransactions,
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
        allocatedAmount: sql<string>`COALESCE((
          SELECT SUM(CAST(${receiptAllocations.amount} AS numeric))
          FROM ${receiptAllocations}
          WHERE ${receiptAllocations.receipt_id} = ${receipts.id}
        ), 0)`.as("allocated_amount"),
      })
      .from(receipts)
      .innerJoin(parties, eq(receipts.party_id, parties.id))
      .where(
        and(
          eq(receipts.business_id, businessId),
          gte(receipts.received_at, start),
          lte(receipts.received_at, end)
        )
      )
      .orderBy(desc(receipts.received_at))
      .limit(limit);
  }

  /**
   * Invoice register: all non-deleted invoices in `invoice_date` range.
   */
  async getInvoiceRegister(businessId: number, startDate: Date, endDate: Date, limit: number) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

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
        totalTax: invoices.total_tax,
        totalAmount: invoices.total_amount,
        paidAmount: invoices.paid_amount,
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
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          gte(invoices.invoice_date, start),
          lte(invoices.invoice_date, end)
        )
      )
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
        createdAt: payments.created_at,
      })
      .from(payments)
      .leftJoin(parties, eq(payments.party_id, parties.id))
      .where(
        and(
          eq(payments.business_id, businessId),
          isNotNull(payments.payment_category),
          gte(payments.created_at, start),
          lte(payments.created_at, end)
        )
      )
      .orderBy(desc(payments.created_at), desc(payments.id))
      .limit(limit);
  }

  async getDashboardReceiptTotals(businessId: number, startDate: Date, endDate: Date) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    const rows = await db
      .select({
        count: sql<number>`count(*)::int`,
        totalAmount: sql<string>`coalesce(sum(cast(${receipts.total_amount} as numeric)), 0)::text`,
      })
      .from(receipts)
      .where(
        and(
          eq(receipts.business_id, businessId),
          gte(receipts.received_at, start),
          lte(receipts.received_at, end)
        )
      );

    return {
      count: Number(rows[0]?.count ?? 0),
      totalAmount: rows[0]?.totalAmount ?? "0",
    };
  }

  async getDashboardInvoiceTotals(businessId: number, startDate: Date, endDate: Date) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    const rows = await db
      .select({
        count: sql<number>`count(*)::int`,
        totalAmount: sql<string>`coalesce(sum(cast(${invoices.total_amount} as numeric)), 0)::text`,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false),
          gte(invoices.invoice_date, start),
          lte(invoices.invoice_date, end)
        )
      );

    return {
      count: Number(rows[0]?.count ?? 0),
      totalAmount: rows[0]?.totalAmount ?? "0",
    };
  }

  /**
   * Open receivable lines (FINAL sale-side invoices with balance due) for aging.
   * `debit_credit_indicator = D` = amounts owed to the business.
   */
  async getReceivablesAgingLines(businessId: number, limit: number) {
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
          eq(invoices.debit_credit_indicator, "D"),
          sql`(cast(${invoices.total_amount} as numeric) - cast(coalesce(${invoices.paid_amount}, 0) as numeric)) > 0.005`
        )
      )
      .orderBy(desc(invoices.invoice_date), desc(invoices.id))
      .limit(limit);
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

  /**
   * Unified transaction register: `business_transactions` in `created_at` range (new rows only; no backfill).
   */
  async getTransactionRegister(businessId: number, startDate: Date, endDate: Date, limit: number) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

    return db
      .select({
        id: businessTransactions.id,
        kind: businessTransactions.kind,
        amount: businessTransactions.amount,
        partyId: businessTransactions.party_id,
        partyName: parties.name,
        referenceType: businessTransactions.reference_type,
        referenceId: businessTransactions.reference_id,
        invoiceType: businessTransactions.invoice_type,
        invoiceNumber: businessTransactions.invoice_number,
        paymentCategory: businessTransactions.payment_category,
        paymentMethod: businessTransactions.payment_method,
        referenceNumber: businessTransactions.reference_number,
        notes: businessTransactions.notes,
        payeeName: businessTransactions.payee_name,
        expenseCategory: businessTransactions.expense_category,
        partyLedgerEntryId: businessTransactions.party_ledger_entry_id,
        createdAt: businessTransactions.created_at,
      })
      .from(businessTransactions)
      .leftJoin(parties, eq(businessTransactions.party_id, parties.id))
      .where(
        and(
          eq(businessTransactions.business_id, businessId),
          gte(businessTransactions.created_at, start),
          lte(businessTransactions.created_at, end)
        )
      )
      .orderBy(desc(businessTransactions.created_at), desc(businessTransactions.id))
      .limit(limit);
  }

  async getDashboardPayoutTotals(businessId: number, startDate: Date, endDate: Date) {
    const start = startOfDay(startDate);
    const end = endOfDay(endDate);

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
          gte(payments.created_at, start),
          lte(payments.created_at, end)
        )
      );

    return {
      count: Number(rows[0]?.count ?? 0),
      totalAmount: rows[0]?.totalAmount ?? "0",
    };
  }
}

export const reportingRepository = new ReportingRepository();

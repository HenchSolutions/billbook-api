import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import {
  INVOICE_STATUS_CANCELLED,
  INVOICE_STATUS_FINAL,
  INVOICE_TYPE_SALE_INVOICE,
} from "../../constants/invoice.js";
import { db } from "../../db/client.js";
import { businessSettings, invoices, receiptAllocations, receipts } from "../../db/schema/index.js";
import type { ReceiptAllocationInput } from "../../types/receipt.types.js";
import type { DrizzleTx } from "../../utils/base-repository.js";
import { assertBusinessValidityForDocuments } from "../../utils/business-validity.js";
import { computeFinancialYear } from "../../utils/financial-year.js";
import { buildFormattedAddress } from "../../utils/format-address.js";
import {
  moneyAdd,
  moneyCompare,
  moneyIsZero,
  moneySubtract,
  toMoneyString,
} from "../../utils/money.js";
import { renderReceiptPdf } from "../../utils/receipt-pdf.js";
import {
  receiptTaggedDisplayAmounts,
  sumReceiptInvoiceAllocationAmounts,
} from "../../utils/receipt-totals.js";
import { getClientIpFromContext } from "../../utils/request-context.js";
import { getSignedUrl, uploadFile } from "../../utils/storage.js";
import { auditService } from "../audit/service.js";
import { businessRepository } from "../business/repository.js";
import { partyLedgerService } from "../parties/ledger.service.js";
import { partyRepository } from "../parties/repository.js";
import { receiptRepository } from "./repository.js";

/** Money-in receipts apply only to sale invoices (receivables). Not sale returns / purchase docs. */
function assertSaleInvoiceForReceiptAllocation(
  invoiceType: string,
  invoiceNumber?: string | null
): void {
  if (invoiceType !== INVOICE_TYPE_SALE_INVOICE) {
    throw new ApiError(
      400,
      `Receipts cannot be allocated to this document type (${invoiceType}). ` +
        `Sale returns and other non-sale invoices represent amounts you owe the party or different flows — ` +
        `record refunds via outbound payments (e.g. SALE_RETURN_REFUND).` +
        (invoiceNumber ? ` Document: ${invoiceNumber}.` : ""),
      { code: ErrorCode.BAD_REQUEST }
    );
  }
}

function mergeAllocationsByInvoice(rows: ReceiptAllocationInput[]): Map<number, string> {
  const m = new Map<number, string>();
  for (const r of rows) {
    const cur = m.get(r.invoiceId) ?? "0.00";
    m.set(r.invoiceId, moneyAdd(cur, toMoneyString(r.amount)));
  }
  return m;
}

export class ReceiptService {
  /**
   * Tags part of a receipt as settling customer **debit** opening (receivable). Ledger already has one
   * PAYMENT credit for the full receipt total — this only enforces caps so the same opening cannot be
   * “settled” twice across receipts and totals never exceed the receipt amount.
   */
  private async assertOpeningBalanceSettlementAllowed(
    tx: DrizzleTx,
    businessId: number,
    partyId: number,
    receiptTotal: string,
    paymentMethod: string,
    sumInvoiceAllocations: string,
    openingSettlement: string,
    excludeReceiptId?: number
  ): Promise<void> {
    const opening = toMoneyString(openingSettlement);
    if (moneyIsZero(opening)) return;

    if (paymentMethod === "OPENING_BALANCE") {
      throw new ApiError(
        400,
        "openingBalanceSettlementAmount must be zero when paymentMethod is OPENING_BALANCE",
        { code: ErrorCode.BAD_REQUEST }
      );
    }

    const applied = moneyAdd(sumInvoiceAllocations, opening);
    if (moneyCompare(applied, receiptTotal) > 0) {
      throw new ApiError(
        400,
        "Invoice allocations plus opening balance settlement exceed receipt total",
        { code: ErrorCode.BAD_REQUEST }
      );
    }

    const netOpening = await partyLedgerService.getPartyNetOpeningBalanceFromLedger(
      businessId,
      partyId,
      tx
    );
    const maxTaggable = moneyCompare(netOpening, "0") > 0 ? netOpening : "0.00";

    const settledWhere =
      excludeReceiptId != null
        ? and(
            eq(receipts.business_id, businessId),
            eq(receipts.party_id, partyId),
            ne(receipts.id, excludeReceiptId)
          )
        : and(eq(receipts.business_id, businessId), eq(receipts.party_id, partyId));

    const sumRows = await tx
      .select({
        s: sql<string>`COALESCE(SUM(CAST(${receipts.opening_balance_settlement_amount} AS numeric)), 0)`,
      })
      .from(receipts)
      .where(settledWhere);

    const alreadySettled = toMoneyString(sumRows[0]?.s ?? "0");
    const remaining = moneySubtract(maxTaggable, alreadySettled);
    if (moneyCompare(opening, remaining) > 0) {
      throw new ApiError(
        400,
        "Opening balance settlement exceeds remaining opening receivable that can be tagged for this party",
        {
          code: ErrorCode.BAD_REQUEST,
          details: {
            maxAmount: remaining,
            partyNetOpening: maxTaggable,
            alreadySettledOnOtherReceipts: alreadySettled,
          },
        }
      );
    }
  }

  /**
   * Resolve FY, next receipt number, and org code for a new receipt (reads only; safe to call before an enclosing transaction).
   */
  async resolveNewReceiptMetadata(
    businessId: number,
    receivedAt: Date
  ): Promise<{
    financialYear: string;
    receiptNumber: string;
    organizationCode: string | null;
  }> {
    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });

    assertBusinessValidityForDocuments(business);

    const settingsRows = await db
      .select()
      .from(businessSettings)
      .where(eq(businessSettings.business_id, businessId))
      .limit(1);
    const settings = settingsRows[0] ?? null;
    const fyStartMonth = settings?.financial_year_start_month ?? business.financial_year_start;
    const financialYear = computeFinancialYear(receivedAt, fyStartMonth);
    const prefix = (settings?.receipt_prefix ?? "REC").trim() || "REC";
    const sequenceStart = settings?.receipt_sequence_start ?? 1;

    const receiptNumber = await receiptRepository.getNextReceiptNumber(businessId, financialYear, {
      prefix,
      sequenceStart,
    });

    return {
      financialYear,
      receiptNumber,
      organizationCode: business.organization_code ?? null,
    };
  }

  /**
   * Insert a receipt row only (no party ledger line). Use when the ledger effect is posted separately
   * (e.g. OPENING_BALANCE for customer credit opening + this receipt for allocations).
   */
  async insertReceiptRowInTx(
    tx: DrizzleTx,
    businessId: number,
    partyId: number,
    userId: number,
    meta: {
      receiptNumber: string;
      financialYear: string;
      organizationCode: string | null;
      receivedAt: Date;
    },
    input: {
      totalAmount: string;
      paymentMethod: string;
      referenceNumber?: string;
      notes?: string;
      openingBalanceSettlementAmount?: string;
    }
  ) {
    const createdIp = getClientIpFromContext() ?? undefined;

    const [rec] = await tx
      .insert(receipts)
      .values({
        business_id: businessId,
        party_id: partyId,
        receipt_number: meta.receiptNumber,
        financial_year: meta.financialYear,
        total_amount: input.totalAmount,
        payment_method: input.paymentMethod,
        reference_number: input.referenceNumber,
        notes: input.notes,
        received_at: meta.receivedAt,
        created_by: userId,
        created_ip: createdIp,
        organization_code: meta.organizationCode,
        opening_balance_settlement_amount: toMoneyString(
          input.openingBalanceSettlementAmount ?? "0"
        ),
      })
      .returning();

    return rec;
  }

  private async applyReceiptAllocationsInTx(
    tx: DrizzleTx,
    businessId: number,
    partyId: number,
    receiptId: number,
    merged: Map<number, string>
  ) {
    for (const [invoiceId, amount] of merged) {
      if (moneyCompare(amount, "0.00") <= 0) continue;
      await tx.execute(sql`SELECT id FROM invoices WHERE id = ${invoiceId} FOR UPDATE`);
      const invRows = await tx
        .select()
        .from(invoices)
        .where(
          and(
            eq(invoices.id, invoiceId),
            eq(invoices.business_id, businessId),
            eq(invoices.is_deleted, false)
          )
        );
      const inv = invRows[0];
      if (!inv) {
        throw new ApiError(404, `Invoice ${invoiceId} not found`, { code: ErrorCode.NOT_FOUND });
      }
      if (inv.party_id !== partyId) {
        throw new ApiError(400, "Invoice does not belong to receipt party", {
          code: ErrorCode.BAD_REQUEST,
        });
      }
      if (inv.status !== INVOICE_STATUS_FINAL) {
        throw new ApiError(409, "Only finalized invoices can receive receipt allocations", {
          code: ErrorCode.CONFLICT,
        });
      }
      assertSaleInvoiceForReceiptAllocation(inv.invoice_type, inv.invoice_number);
      const due = moneySubtract(toMoneyString(inv.total_amount), toMoneyString(inv.paid_amount));
      if (moneyCompare(amount, due) > 0) {
        throw new ApiError(400, `Allocation for invoice ${invoiceId} exceeds balance due`, {
          code: ErrorCode.BAD_REQUEST,
          details: { invoiceId, maxAmount: due },
        });
      }
      await tx.insert(receiptAllocations).values({
        receipt_id: receiptId,
        invoice_id: invoiceId,
        amount,
      });
      await tx
        .update(invoices)
        .set({
          paid_amount: moneyAdd(toMoneyString(inv.paid_amount), amount),
          storage_path: null,
          updated_at: new Date(),
        })
        .where(eq(invoices.id, invoiceId));
    }
  }

  /**
   * Insert receipt, PAYMENT ledger credit, and optional invoice allocations. Must run inside an existing transaction.
   */
  async insertReceiptWithLedgerInTx(
    tx: DrizzleTx,
    businessId: number,
    partyId: number,
    userId: number,
    meta: {
      receiptNumber: string;
      financialYear: string;
      organizationCode: string | null;
      receivedAt: Date;
    },
    input: {
      totalAmount: string;
      paymentMethod: string;
      referenceNumber?: string;
      notes?: string;
      allocations?: ReceiptAllocationInput[];
      openingBalanceSettlementAmount?: string;
    }
  ) {
    const merged = input.allocations?.length
      ? mergeAllocationsByInvoice(input.allocations)
      : new Map<number, string>();

    let sumAlloc = "0.00";
    for (const amt of merged.values()) {
      sumAlloc = moneyAdd(sumAlloc, amt);
    }
    if (moneyCompare(sumAlloc, input.totalAmount) > 0) {
      throw new ApiError(400, "Allocated amounts exceed receipt total", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const openingSettlement = toMoneyString(input.openingBalanceSettlementAmount ?? "0");
    await this.assertOpeningBalanceSettlementAllowed(
      tx,
      businessId,
      partyId,
      input.totalAmount,
      input.paymentMethod,
      sumAlloc,
      openingSettlement,
      undefined
    );

    const rec = await this.insertReceiptRowInTx(tx, businessId, partyId, userId, meta, input);

    await partyLedgerService.appendEntry(
      {
        businessId,
        partyId,
        entryType: "PAYMENT",
        referenceType: "RECEIPT",
        referenceId: rec.id,
        creditAmount: input.totalAmount,
        createdAt: rec.created_at,
      },
      tx
    );

    await this.applyReceiptAllocationsInTx(tx, businessId, partyId, rec.id, merged);

    return rec;
  }

  async getOwnedReceipt(receiptId: number, businessId: number) {
    const row = await db.query.receipts.findFirst({
      where: and(eq(receipts.id, receiptId), eq(receipts.business_id, businessId)),
      with: {
        allocations: { with: { invoice: true } },
        party: true,
      },
    });
    if (!row) throw new ApiError(404, "Receipt not found", { code: ErrorCode.NOT_FOUND });
    return row;
  }

  /**
   * Create a receipt (money in). Optional allocations apply amounts to invoices.
   * Ledger: one PAYMENT credit for full receipt total (referenceType RECEIPT).
   */
  async createReceipt(
    businessId: number,
    partyId: number,
    userId: number,
    input: {
      totalAmount: string;
      paymentMethod: string;
      referenceNumber?: string;
      notes?: string;
      receivedAt?: Date;
      allocations?: ReceiptAllocationInput[];
      openingBalanceSettlementAmount?: string;
    },
    actorRole?: string
  ) {
    const party = await partyRepository.findById(partyId);
    if (!party || party.business_id !== businessId) {
      throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    }

    const receivedAt = input.receivedAt ?? new Date();
    const meta = await this.resolveNewReceiptMetadata(businessId, receivedAt);

    const merged = input.allocations?.length
      ? mergeAllocationsByInvoice(input.allocations)
      : new Map<number, string>();
    let sumAlloc = "0.00";
    for (const amt of merged.values()) {
      sumAlloc = moneyAdd(sumAlloc, amt);
    }
    const openingTag = toMoneyString(input.openingBalanceSettlementAmount ?? "0");
    const allocatedForAudit = moneyAdd(sumAlloc, openingTag);

    const result = await db.transaction(async (tx) => {
      return this.insertReceiptWithLedgerInTx(
        tx,
        businessId,
        partyId,
        userId,
        { ...meta, receivedAt },
        input
      );
    });

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "RECEIPT",
      result.id,
      {
        receiptNumber: result.receipt_number,
        partyId,
        totalAmount: input.totalAmount,
        allocated: allocatedForAudit,
        openingBalanceSettlement: openingTag,
      },
      actorRole
    );

    return this.getOwnedReceipt(result.id, businessId);
  }

  /** Locks the receipt so it can't be cancelled or re-allocated by two requests at once. */
  private async lockReceipt(tx: DrizzleTx, receiptId: number, businessId: number) {
    const [row] = await tx
      .select()
      .from(receipts)
      .where(and(eq(receipts.id, receiptId), eq(receipts.business_id, businessId)))
      .for("update");
    if (!row) throw new ApiError(404, "Receipt not found", { code: ErrorCode.NOT_FOUND });
    if (row.cancelled_at) {
      throw new ApiError(409, "This receipt was cancelled", { code: ErrorCode.CONFLICT });
    }
    return row;
  }

  /** Gives the allocated amounts back to their invoices. The invoices must already be locked. */
  private async removeAllocationsInTx(
    tx: DrizzleTx,
    receiptId: number,
    allocations: (typeof receiptAllocations.$inferSelect)[]
  ) {
    for (const old of allocations) {
      const [inv] = await tx.select().from(invoices).where(eq(invoices.id, old.invoice_id));
      if (!inv) continue;
      await tx
        .update(invoices)
        .set({
          paid_amount: moneySubtract(toMoneyString(inv.paid_amount), toMoneyString(old.amount)),
          storage_path: null,
          updated_at: new Date(),
        })
        .where(eq(invoices.id, old.invoice_id));
    }
    await tx.delete(receiptAllocations).where(eq(receiptAllocations.receipt_id, receiptId));
  }

  /**
   * Cancel a receipt entered by mistake: its bills become unpaid again and the party ledger gets an
   * opposite entry. The receipt keeps its number and stays in the list.
   */
  async cancelReceipt(receiptId: number, businessId: number, userId: number, actorRole?: string) {
    const cancelled = await db.transaction(async (tx) => {
      const receipt = await this.lockReceipt(tx, receiptId, businessId);
      if (receipt.payment_method === "OPENING_BALANCE") {
        throw new ApiError(
          409,
          "This receipt comes from the customer's opening balance. Change the opening balance instead.",
          { code: ErrorCode.CONFLICT }
        );
      }
      // Party before invoices, the same order as creating a receipt, so the two can't deadlock.
      await partyLedgerService.appendEntry(
        {
          businessId,
          partyId: receipt.party_id,
          entryType: "PAYMENT",
          referenceType: "RECEIPT_VOID",
          referenceId: receiptId,
          debitAmount: receipt.total_amount,
        },
        tx
      );

      const allocations = await tx
        .select()
        .from(receiptAllocations)
        .where(eq(receiptAllocations.receipt_id, receiptId));
      if (allocations.length) {
        await tx
          .select({ id: invoices.id })
          .from(invoices)
          .where(
            inArray(
              invoices.id,
              allocations.map((a) => a.invoice_id)
            )
          )
          .orderBy(asc(invoices.id))
          .for("update");
      }
      await this.removeAllocationsInTx(tx, receiptId, allocations);

      await tx
        .update(receipts)
        .set({
          cancelled_at: new Date(),
          opening_balance_settlement_amount: "0.00",
          storage_path: null,
        })
        .where(eq(receipts.id, receiptId));
      return { receipt, allocations };
    });

    await auditService.logAction(
      businessId,
      userId,
      "CANCEL",
      "RECEIPT",
      receiptId,
      {
        receiptNumber: cancelled.receipt.receipt_number,
        partyId: cancelled.receipt.party_id,
        totalAmount: cancelled.receipt.total_amount,
        openingBalanceSettlement: cancelled.receipt.opening_balance_settlement_amount,
        allocations: Object.fromEntries(cancelled.allocations.map((a) => [a.invoice_id, a.amount])),
      },
      actorRole
    );

    return this.getOwnedReceipt(receiptId, businessId);
  }

  /**
   * Replace all allocations for a receipt. Unallocated balance = total - sum(allocations).
   */
  async setReceiptAllocations(
    receiptId: number,
    businessId: number,
    userId: number,
    allocationInputs: ReceiptAllocationInput[],
    actorRole?: string,
    opts?: { openingBalanceSettlementAmount?: string }
  ) {
    const receipt = await this.getOwnedReceipt(receiptId, businessId);
    const merged = mergeAllocationsByInvoice(allocationInputs);

    let sumAlloc = "0.00";
    for (const amt of merged.values()) {
      sumAlloc = moneyAdd(sumAlloc, amt);
    }
    const resolvedOpening =
      opts?.openingBalanceSettlementAmount !== undefined
        ? toMoneyString(opts.openingBalanceSettlementAmount)
        : toMoneyString(receipt.opening_balance_settlement_amount ?? "0");

    if (
      moneyCompare(moneyAdd(sumAlloc, resolvedOpening), toMoneyString(receipt.total_amount)) > 0
    ) {
      throw new ApiError(400, "Allocated amounts exceed receipt total", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    await db.transaction(async (tx) => {
      await this.lockReceipt(tx, receiptId, businessId);
      const oldAllocs = await tx
        .select()
        .from(receiptAllocations)
        .where(eq(receiptAllocations.receipt_id, receiptId));

      const ids = [...new Set([...oldAllocs.map((a) => a.invoice_id), ...merged.keys()])];
      for (const iid of ids) {
        await tx.execute(sql`SELECT id FROM invoices WHERE id = ${iid} FOR UPDATE`);
      }

      await this.assertOpeningBalanceSettlementAllowed(
        tx,
        businessId,
        receipt.party_id,
        toMoneyString(receipt.total_amount),
        receipt.payment_method,
        sumAlloc,
        resolvedOpening,
        receiptId
      );

      await this.removeAllocationsInTx(tx, receiptId, oldAllocs);

      for (const [invoiceId, amount] of merged) {
        if (moneyCompare(amount, "0.00") <= 0) continue;
        const invRows = await tx
          .select()
          .from(invoices)
          .where(
            and(
              eq(invoices.id, invoiceId),
              eq(invoices.business_id, businessId),
              eq(invoices.is_deleted, false)
            )
          );
        const inv = invRows[0];
        if (!inv) {
          throw new ApiError(404, `Invoice ${invoiceId} not found`, { code: ErrorCode.NOT_FOUND });
        }
        if (inv.party_id !== receipt.party_id) {
          throw new ApiError(400, "Invoice does not belong to receipt party", {
            code: ErrorCode.BAD_REQUEST,
          });
        }
        if (inv.status !== INVOICE_STATUS_FINAL) {
          throw new ApiError(409, "Only finalized invoices can receive receipt allocations", {
            code: ErrorCode.CONFLICT,
          });
        }
        assertSaleInvoiceForReceiptAllocation(inv.invoice_type, inv.invoice_number);
        const due = moneySubtract(toMoneyString(inv.total_amount), toMoneyString(inv.paid_amount));
        if (moneyCompare(amount, due) > 0) {
          throw new ApiError(400, `Allocation for invoice ${invoiceId} exceeds balance due`, {
            code: ErrorCode.BAD_REQUEST,
            details: { invoiceId, maxAmount: due },
          });
        }
        await tx.insert(receiptAllocations).values({
          receipt_id: receiptId,
          invoice_id: invoiceId,
          amount,
        });
        await tx
          .update(invoices)
          .set({
            paid_amount: moneyAdd(toMoneyString(inv.paid_amount), amount),
            storage_path: null,
            updated_at: new Date(),
          })
          .where(eq(invoices.id, invoiceId));
      }

      await tx
        .update(receipts)
        .set({
          opening_balance_settlement_amount: resolvedOpening,
          storage_path: null,
        })
        .where(eq(receipts.id, receiptId));
    });

    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "RECEIPT",
      receiptId,
      {
        allocations: Object.fromEntries(merged),
        openingBalanceSettlement: resolvedOpening,
      },
      actorRole
    );

    return this.getOwnedReceipt(receiptId, businessId);
  }

  /**
   * List open (unpaid/partial) FINAL invoices for tagging UI.
   */
  async listAllocationsForInvoice(invoiceId: number, businessId: number) {
    const rows = await db
      .select({
        allocation: receiptAllocations,
        receipt: receipts,
      })
      .from(receiptAllocations)
      .innerJoin(receipts, eq(receiptAllocations.receipt_id, receipts.id))
      .where(
        and(eq(receiptAllocations.invoice_id, invoiceId), eq(receipts.business_id, businessId))
      )
      .orderBy(asc(receiptAllocations.created_at));

    return rows;
  }

  async listPartyOpenInvoices(businessId: number, partyId: number) {
    const rows = await db
      .select({
        id: invoices.id,
        invoice_number: invoices.invoice_number,
        invoice_date: invoices.invoice_date,
        total_amount: invoices.total_amount,
        paid_amount: invoices.paid_amount,
        status: invoices.status,
      })
      .from(invoices)
      .where(
        and(
          eq(invoices.business_id, businessId),
          eq(invoices.party_id, partyId),
          eq(invoices.status, INVOICE_STATUS_FINAL),
          eq(invoices.invoice_type, INVOICE_TYPE_SALE_INVOICE),
          eq(invoices.is_deleted, false)
        )
      )
      .orderBy(asc(invoices.invoice_date), asc(invoices.id));

    return rows.map((r) => {
      const total = toMoneyString(r.total_amount);
      const paid = toMoneyString(r.paid_amount);
      const due = moneySubtract(total, paid);
      return {
        id: r.id,
        invoiceNumber: r.invoice_number,
        invoiceDate: r.invoice_date,
        totalAmount: total,
        paidAmount: paid,
        dueAmount: due,
        status: r.status,
        invoiceType: "SALE_INVOICE",
      };
    });
  }

  async listReceipts(
    businessId: number,
    opts: { partyId?: number; limit?: number; offset?: number }
  ) {
    const limit = opts.limit ?? 50;
    const offset = opts.offset ?? 0;
    const conds = [eq(receipts.business_id, businessId)];
    if (opts.partyId != null) {
      conds.push(eq(receipts.party_id, opts.partyId));
    }
    const whereClause = and(...conds);

    const rows = await db.query.receipts.findMany({
      where: whereClause,
      with: { allocations: true, party: true },
      orderBy: [desc(receipts.received_at), desc(receipts.id)],
      limit,
      offset,
    });

    const mapped = rows.map((r) => {
      const allocSum = sumReceiptInvoiceAllocationAmounts(r.allocations ?? []);
      const { totalAmount, allocatedAmount, unallocatedAmount, openingBalanceSettlementAmount } =
        receiptTaggedDisplayAmounts({
          totalAmount: r.total_amount,
          invoiceAllocationsSum: allocSum,
          openingBalanceSettlementAmount: r.opening_balance_settlement_amount,
          cancelled: r.cancelled_at != null,
        });
      return {
        id: r.id,
        receiptNumber: r.receipt_number,
        financialYear: r.financial_year,
        partyId: r.party_id,
        partyName: r.party?.name ?? null,
        totalAmount,
        allocatedAmount,
        unallocatedAmount,
        openingBalanceSettlementAmount,
        paymentMethod: r.payment_method,
        referenceNumber: r.reference_number,
        receivedAt: r.received_at,
        createdAt: r.created_at,
        cancelledAt: r.cancelled_at,
      };
    });

    const [countRow] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(receipts)
      .where(whereClause);

    return { receipts: mapped, total: countRow?.n ?? 0 };
  }

  /**
   * Record payment against one invoice: creates a receipt for the paid amount and
   * allocates up to invoice balance; excess stays unallocated on the receipt.
   */
  async recordPaymentForInvoice(
    businessId: number,
    invoiceId: number,
    partyId: number,
    paymentAmount: string,
    paymentMethod: string,
    userId: number,
    referenceNumber?: string,
    notes?: string,
    actorRole?: string,
    receivedAt?: Date
  ) {
    const invRows = await db
      .select()
      .from(invoices)
      .where(
        and(
          eq(invoices.id, invoiceId),
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false)
        )
      );
    const inv = invRows[0];
    if (!inv) throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    if (inv.party_id !== partyId) {
      throw new ApiError(400, "Party does not match invoice", { code: ErrorCode.BAD_REQUEST });
    }
    if (inv.status === INVOICE_STATUS_CANCELLED) {
      throw new ApiError(409, "Cannot record payment on cancelled invoice", {
        code: ErrorCode.CONFLICT,
      });
    }
    if (inv.status !== INVOICE_STATUS_FINAL) {
      throw new ApiError(409, "Payments can only be recorded on finalized invoices", {
        code: ErrorCode.CONFLICT,
      });
    }
    assertSaleInvoiceForReceiptAllocation(inv.invoice_type, inv.invoice_number);

    const due = moneySubtract(toMoneyString(inv.total_amount), toMoneyString(inv.paid_amount));
    if (moneyCompare(due, "0.00") <= 0) {
      throw new ApiError(400, "Invoice is already fully paid", { code: ErrorCode.BAD_REQUEST });
    }

    const allocAmount = moneyCompare(paymentAmount, due) <= 0 ? paymentAmount : due;

    const allocations: ReceiptAllocationInput[] =
      moneyCompare(allocAmount, "0.00") > 0 ? [{ invoiceId, amount: allocAmount }] : [];

    const receiptRow = await this.createReceipt(
      businessId,
      partyId,
      userId,
      {
        totalAmount: paymentAmount,
        paymentMethod,
        referenceNumber,
        notes,
        receivedAt,
        allocations,
      },
      actorRole
    );

    const unallocated = moneySubtract(paymentAmount, allocAmount);
    return {
      receipt: {
        id: receiptRow.id,
        receiptNumber: receiptRow.receipt_number,
        totalAmount: toMoneyString(receiptRow.total_amount),
        unallocatedAmount: unallocated,
        paymentMethod: receiptRow.payment_method,
        referenceNumber: receiptRow.reference_number,
        notes: receiptRow.notes,
        receivedAt: receiptRow.received_at,
        createdAt: receiptRow.created_at,
      },
      allocatedToThisInvoice: allocAmount,
      invoicePaidAmountAfter: moneyAdd(toMoneyString(inv.paid_amount), allocAmount),
    };
  }

  async getReceiptPdfMetadata(receiptId: number, businessId: number) {
    const receipt = await this.getOwnedReceipt(receiptId, businessId);
    if (receipt.cancelled_at) {
      throw new ApiError(409, "This receipt was cancelled", { code: ErrorCode.CONFLICT });
    }
    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });

    const storagePath = `receipts/${businessId}/${receipt.receipt_number}.pdf`;
    if (receipt.storage_path === storagePath) {
      try {
        const url = await getSignedUrl(receipt.storage_path);
        if (url) {
          return {
            downloadUrl: url,
            generatedAt: new Date().toISOString(),
            storageConfigured: true as const,
          };
        }
      } catch {
        void 0;
      }
    }

    const party = receipt.party;
    const pdfData = {
      receiptNumber: receipt.receipt_number,
      receivedAt: receipt.received_at,
      businessName: business.name,
      businessGstin: business.gstin,
      businessEmail: business.email,
      businessLogoUrl: business.logo_url,
      businessAddressLine: buildFormattedAddress({
        street: business.street,
        area: business.area,
        city: business.city,
        state: business.state,
        pincode: business.pincode,
        country: business.country,
      }),
      businessPhone: business.phone,
      partyName: party?.name ?? "—",
      partyPhone: party?.phone ?? null,
      partyAddress: party
        ? buildFormattedAddress({
            street: party.address,
            city: party.city,
            state: party.state,
            pincode: party.postal_code,
          }) || null
        : null,
      totalAmount: toMoneyString(receipt.total_amount),
      paymentMethod: receipt.payment_method,
      referenceNumber: receipt.reference_number,
      notes: receipt.notes,
    };

    const pdfBytes = await renderReceiptPdf(pdfData);
    const stored = await uploadFile(storagePath, Buffer.from(pdfBytes), "application/pdf");
    if (!stored) {
      return {
        downloadUrl: null,
        generatedAt: new Date().toISOString(),
        storageConfigured: false as const,
      };
    }

    await db.update(receipts).set({ storage_path: stored }).where(eq(receipts.id, receiptId));
    const signed = await getSignedUrl(stored);
    return {
      downloadUrl: signed ?? stored,
      generatedAt: new Date().toISOString(),
      storageConfigured: true as const,
    };
  }
}

export const receiptService = new ReceiptService();

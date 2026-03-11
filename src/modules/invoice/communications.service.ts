import { and, desc, eq, sql } from "drizzle-orm";
import {
  ApiError,
  ErrorCode,
  INVOICE_COMMUNICATION_ACTION_REMINDER,
  INVOICE_COMMUNICATION_ACTION_SENT,
  type InvoiceCommunicationAction,
  type InvoiceCommunicationChannel,
} from "../../constants/index.js";
import { db } from "../../db/client.js";
import { invoiceCommunications, invoices } from "../../db/schema/index.js";
import { auditService } from "../audit/service.js";

function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;

  // Drizzle/Postgres driver errors can be wrapped; check common nesting shapes.
  const candidates: unknown[] = [
    err,
    (err as { cause?: unknown }).cause,
    (err as { driverError?: unknown }).driverError,
    (err as { originalError?: unknown }).originalError,
    (err as { error?: unknown }).error,
    (err as { cause?: { cause?: unknown } }).cause?.cause,
  ];

  for (const c of candidates) {
    if (!c || typeof c !== "object") continue;
    const code = (c as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }

  return undefined;
}

function getErrorMessage(err: unknown): string {
  if (!err) return "";
  if (typeof err === "string") return err;
  if (err instanceof Error) return err.message;
  if (typeof err === "object") {
    const message = (err as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

export class InvoiceCommunicationsService {
  private async getOwnedInvoice(invoiceId: number, businessId: number) {
    const rows = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(
        and(
          eq(invoices.id, invoiceId),
          eq(invoices.business_id, businessId),
          eq(invoices.is_deleted, false)
        )
      )
      .limit(1);

    if (!rows.length) {
      throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    }
  }

  /**
   * Idempotent per day per invoice + action.
   * No actual messaging logic.
   */
  async mark(
    businessId: number,
    invoiceId: number,
    action: InvoiceCommunicationAction,
    channel: InvoiceCommunicationChannel,
    metadata: unknown,
    userId: number,
    actorRole?: string
  ) {
    await this.getOwnedInvoice(invoiceId, businessId);

    try {
      const inserted = await db
        .insert(invoiceCommunications)
        .values({
          business_id: businessId,
          invoice_id: invoiceId,
          action,
          channel,
          metadata: (metadata ?? null) as unknown,
          // action_date defaults to CURRENT_DATE
        })
        .returning();

      const comm = inserted[0];

      await auditService.logAction(
        businessId,
        userId,
        "CREATE",
        "INVOICE_COMMUNICATION",
        comm.id,
        { invoiceId, action, channel },
        actorRole
      );

      return comm;
    } catch (err: unknown) {
      // Unique violation => already marked today
      const pgCode = getPgErrorCode(err);
      const message = getErrorMessage(err);

      if (
        pgCode === "23505" ||
        /duplicate key value violates unique constraint/i.test(message) ||
        /uq_invoice_communications_per_day/i.test(message)
      ) {
        const existing = await db
          .select()
          .from(invoiceCommunications)
          .where(
            and(
              eq(invoiceCommunications.business_id, businessId),
              eq(invoiceCommunications.invoice_id, invoiceId),
              eq(invoiceCommunications.action, action),
              eq(invoiceCommunications.action_date, sql`CURRENT_DATE`)
            )
          )
          .limit(1);

        if (existing.length) return existing[0];
      }

      throw err;
    }
  }

  /**
   * Returns whether SENT/REMINDER are marked for CURRENT_DATE,
   * plus the latest record for each action.
   */
  async getStatus(businessId: number, invoiceId: number) {
    await this.getOwnedInvoice(invoiceId, businessId);

    const todayRows = await db
      .select({ action: invoiceCommunications.action })
      .from(invoiceCommunications)
      .where(
        and(
          eq(invoiceCommunications.business_id, businessId),
          eq(invoiceCommunications.invoice_id, invoiceId),
          eq(invoiceCommunications.action_date, sql`CURRENT_DATE`)
        )
      );

    const sentToday = todayRows.some((r) => r.action === INVOICE_COMMUNICATION_ACTION_SENT);
    const reminderToday = todayRows.some((r) => r.action === INVOICE_COMMUNICATION_ACTION_REMINDER);

    const latestRows = await db
      .select()
      .from(invoiceCommunications)
      .where(
        and(
          eq(invoiceCommunications.business_id, businessId),
          eq(invoiceCommunications.invoice_id, invoiceId)
        )
      )
      .orderBy(desc(invoiceCommunications.created_at))
      .limit(50);

    const latestSent =
      latestRows.find((r) => r.action === INVOICE_COMMUNICATION_ACTION_SENT) ?? null;
    const latestReminder =
      latestRows.find((r) => r.action === INVOICE_COMMUNICATION_ACTION_REMINDER) ?? null;

    return {
      invoiceId,
      sent: {
        today: sentToday,
        latest: latestSent,
      },
      reminder: {
        today: reminderToday,
        latest: latestReminder,
      },
    };
  }
}

export const invoiceCommunicationsService = new InvoiceCommunicationsService();

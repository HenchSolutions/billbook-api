import { and, desc, eq, sql } from "drizzle-orm";
import {
  ApiError,
  ErrorCode,
  INVOICE_COMMUNICATION_ACTION_REMINDER,
  INVOICE_COMMUNICATION_ACTION_SENT,
  INVOICE_STATUS_CANCELLED,
  INVOICE_STATUS_FINAL,
  type InvoiceCommunicationAction,
  type InvoiceCommunicationChannel,
} from "../../constants/index.js";
import { db } from "../../db/client.js";
import { invoiceCommunications, invoices } from "../../db/schema/index.js";
import {
  buildPartyInvoiceEmailMessage,
  buildPartyInvoicePlainText,
  type PartyInvoiceTemplateInput,
} from "../../templates/email/index.js";
import { emailService } from "../../utils/email.js";
import { moneySubtract, toMoneyString } from "../../utils/money.js";
import { sendPartyInvoiceWhatsAppStub } from "../../utils/whatsapp-delivery.js";
import { auditService } from "../audit/service.js";
import { businessRepository } from "../business/repository.js";
import {
  invoiceDocumentLabel,
  resolveInvoicePartyEmail,
  resolveInvoicePartyPhone,
  resolvePartyGreetingName,
} from "./invoice-party-recipient.js";
import { invoiceRepository } from "./repository.js";

function getPgErrorCode(err: unknown): string | undefined {
  if (!err || typeof err !== "object") return undefined;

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

function formatDateYmd(value: Date | null | undefined): string | null {
  if (value == null) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

type InvoiceCommunicationDeliveryInfo =
  | {
      channel: "EMAIL";
      outcome: "sent";
      to: string;
    }
  | {
      channel: "EMAIL";
      outcome: "failed";
      message: string;
    }
  | {
      channel: "WHATSAPP";
      outcome: "skipped_integration_pending";
      to: string;
      messagePreview: string;
    }
  | {
      channel: "EMAIL" | "WHATSAPP";
      outcome: "already_recorded_today";
    };

interface InvoiceCommunicationWithDelivery {
  communication: {
    id: number;
    businessId: number;
    invoiceId: number;
    channel: string;
    action: string;
    metadata: unknown;
    actionDate: string;
    createdAt: Date;
  };
  delivery: InvoiceCommunicationDeliveryInfo;
}

function formatActionDateLabel(value: string | Date): string {
  if (typeof value === "string") return value.length >= 10 ? value.slice(0, 10) : value;
  return value.toISOString().slice(0, 10);
}

function toCommunicationDto(row: typeof invoiceCommunications.$inferSelect) {
  return {
    id: row.id,
    businessId: row.business_id,
    invoiceId: row.invoice_id,
    channel: row.channel,
    action: row.action,
    metadata: row.metadata,
    actionDate: formatActionDateLabel(row.action_date),
    createdAt: row.created_at,
  };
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

  private async findCommunicationToday(
    businessId: number,
    invoiceId: number,
    action: InvoiceCommunicationAction
  ) {
    const rows = await db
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
    return rows[0] ?? null;
  }

  private buildTemplateInput(
    kind: PartyInvoiceTemplateInput["kind"],
    businessName: string,
    invoice: NonNullable<Awaited<ReturnType<typeof invoiceRepository.getInvoiceWithItems>>>
  ): PartyInvoiceTemplateInput {
    const party = invoice.party;
    if (!party) {
      throw new ApiError(500, "Invoice party data missing");
    }

    const total = toMoneyString(invoice.total_amount);
    const paid = toMoneyString(invoice.paid_amount);
    const balance = moneySubtract(total, paid);
    const dc = invoice.debit_credit_indicator?.trim();
    const balanceLabel = dc === "C" ? "Balance payable" : "Balance due";

    return {
      kind,
      businessName,
      partyDisplayName: resolvePartyGreetingName(party),
      documentLabel: invoiceDocumentLabel(invoice.invoice_type),
      invoiceNumber: invoice.invoice_number,
      invoiceDateLabel: formatDateYmd(invoice.invoice_date) ?? "—",
      dueDateLabel: formatDateYmd(invoice.due_date),
      totalAmount: total,
      paidAmount: paid,
      balanceAmount: balance,
      balanceLabel,
    };
  }

  private async assertInvoiceReadyForPartyNotify(
    invoice: NonNullable<Awaited<ReturnType<typeof invoiceRepository.getInvoiceWithItems>>>
  ) {
    if (invoice.status === INVOICE_STATUS_CANCELLED) {
      throw new ApiError(409, "Cannot notify party for a cancelled invoice", {
        code: ErrorCode.CONFLICT,
      });
    }
    if (invoice.status !== INVOICE_STATUS_FINAL) {
      throw new ApiError(409, "Invoice must be finalized before notifying the party", {
        code: ErrorCode.CONFLICT,
      });
    }
    if (!invoice.party) {
      throw new ApiError(404, "Party not found for invoice", { code: ErrorCode.NOT_FOUND });
    }
  }

  private async insertCommunication(
    businessId: number,
    invoiceId: number,
    action: InvoiceCommunicationAction,
    channel: InvoiceCommunicationChannel,
    metadata: unknown,
    userId: number,
    actorRole?: string
  ): Promise<typeof invoiceCommunications.$inferSelect> {
    try {
      const inserted = await db
        .insert(invoiceCommunications)
        .values({
          business_id: businessId,
          invoice_id: invoiceId,
          action,
          channel,
          metadata: (metadata ?? null) as unknown,
        })
        .returning();

      const comm = inserted[0];
      if (!comm) throw new Error("Insert returned no row");

      await auditService.logAction(
        businessId,
        userId,
        "CREATE",
        "INVOICE_COMMUNICATION",
        comm.id,
        // WhatsApp is only opened on the user's device; whether they pressed send is unknown.
        { invoiceId, action: channel === "WHATSAPP" ? "OPENED" : action, channel },
        actorRole
      );

      return comm;
    } catch (err: unknown) {
      const pgCode = getPgErrorCode(err);
      const message = getErrorMessage(err);

      if (
        pgCode === "23505" ||
        /duplicate key value violates unique constraint/i.test(message) ||
        /uq_invoice_communications_per_day/i.test(message)
      ) {
        const existing = await this.findCommunicationToday(businessId, invoiceId, action);
        if (existing) return existing;
      }

      throw err;
    }
  }

  /**
   * Payment reminder: sends HTML email to party (or consignee email), then records REMINDER + EMAIL for today.
   */
  async sendPaymentReminderEmail(
    businessId: number,
    invoiceId: number,
    metadata: unknown,
    userId: number,
    actorRole?: string
  ): Promise<InvoiceCommunicationWithDelivery> {
    await this.getOwnedInvoice(invoiceId, businessId);

    const existing = await this.findCommunicationToday(
      businessId,
      invoiceId,
      INVOICE_COMMUNICATION_ACTION_REMINDER
    );
    if (existing) {
      return {
        communication: toCommunicationDto(existing),
        delivery: { channel: "EMAIL", outcome: "already_recorded_today" },
      };
    }

    const invoice = await invoiceRepository.getInvoiceWithItems(invoiceId);
    if (!invoice || invoice.business_id !== businessId) {
      throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    }
    await this.assertInvoiceReadyForPartyNotify(invoice);

    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });

    const toEmail = resolveInvoicePartyEmail(invoice.party, invoice);
    if (!toEmail) {
      throw new ApiError(
        400,
        "No email on file for this party (or consignee). Add an email to the party or invoice consignee to send a reminder.",
        { code: ErrorCode.BAD_REQUEST }
      );
    }

    const template = this.buildTemplateInput("payment_reminder", business.name, invoice);
    const { subject, html } = buildPartyInvoiceEmailMessage(template);

    try {
      await emailService.sendRenderedEmail({ to: toEmail, subject, html });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Email delivery failed";
      throw new ApiError(503, `Could not send reminder email: ${msg}`, {
        details: { cause: String(err) },
      });
    }

    const comm = await this.insertCommunication(
      businessId,
      invoiceId,
      INVOICE_COMMUNICATION_ACTION_REMINDER,
      "EMAIL",
      {
        ...(typeof metadata === "object" && metadata !== null ? metadata : {}),
        recipientEmail: toEmail,
      },
      userId,
      actorRole
    );

    return {
      communication: toCommunicationDto(comm),
      delivery: { channel: "EMAIL", outcome: "sent", to: toEmail },
    };
  }

  /**
   * Invoice shared notice: prepares WhatsApp body and calls stub provider; records SENT + WHATSAPP for today.
   */
  async sendInvoiceSharedWhatsApp(
    businessId: number,
    invoiceId: number,
    metadata: unknown,
    userId: number,
    actorRole?: string
  ): Promise<InvoiceCommunicationWithDelivery> {
    await this.getOwnedInvoice(invoiceId, businessId);

    const existing = await this.findCommunicationToday(
      businessId,
      invoiceId,
      INVOICE_COMMUNICATION_ACTION_SENT
    );
    if (existing) {
      return {
        communication: toCommunicationDto(existing),
        delivery: { channel: "WHATSAPP", outcome: "already_recorded_today" },
      };
    }

    const invoice = await invoiceRepository.getInvoiceWithItems(invoiceId);
    if (!invoice || invoice.business_id !== businessId) {
      throw new ApiError(404, "Invoice not found", { code: ErrorCode.NOT_FOUND });
    }
    await this.assertInvoiceReadyForPartyNotify(invoice);

    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });

    const toPhone = resolveInvoicePartyPhone(invoice.party, invoice);
    if (!toPhone) {
      throw new ApiError(
        400,
        "No phone on file for this party (or consignee). Add a phone number to send a WhatsApp notice.",
        { code: ErrorCode.BAD_REQUEST }
      );
    }

    const template = this.buildTemplateInput("document_shared", business.name, invoice);
    const plain = buildPartyInvoicePlainText(template);
    const wa = await sendPartyInvoiceWhatsAppStub({ toPhone, messageBody: plain });

    const comm = await this.insertCommunication(
      businessId,
      invoiceId,
      INVOICE_COMMUNICATION_ACTION_SENT,
      "WHATSAPP",
      {
        ...(typeof metadata === "object" && metadata !== null ? metadata : {}),
        recipientPhone: wa.toPhone,
        whatsappStatus: wa.status,
        whatsappReason: wa.reason,
      },
      userId,
      actorRole
    );

    return {
      communication: toCommunicationDto(comm),
      delivery: {
        channel: "WHATSAPP",
        outcome: "skipped_integration_pending",
        to: wa.toPhone,
        messagePreview: wa.messageBody,
      },
    };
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

/**
 * Invoice → party (customer/vendor) notification copy: HTML email + plain text (WhatsApp / SMS).
 */

import { escapeHtml } from "./shared.js";

export type PartyInvoiceNotifyKind = "payment_reminder" | "document_shared";

export interface PartyInvoiceTemplateInput {
  kind: PartyInvoiceNotifyKind;
  businessName: string;
  /** Party / bill-to name */
  partyDisplayName: string;
  documentLabel: string;
  invoiceNumber: string;
  invoiceDateLabel: string;
  dueDateLabel: string | null;
  totalAmount: string;
  paidAmount: string;
  balanceAmount: string;
  /** "Balance due" (they owe you) vs "Balance payable" (you owe them) */
  balanceLabel: string;
}

function documentTitle(kind: PartyInvoiceNotifyKind, documentLabel: string): string {
  if (kind === "payment_reminder") {
    return `Payment reminder — ${documentLabel}`;
  }
  return `${documentLabel} from us`;
}

function buildPartyInvoiceEmailSubject(
  kind: PartyInvoiceNotifyKind,
  businessName: string,
  invoiceNumber: string,
  documentLabel: string
): string {
  const short = documentTitle(kind, documentLabel);
  return `${short} · ${invoiceNumber} · ${businessName}`;
}

export function buildPartyInvoicePlainText(input: PartyInvoiceTemplateInput): string {
  const { kind, businessName, partyDisplayName, documentLabel, invoiceNumber } = input;
  const lines: string[] = [];

  if (kind === "payment_reminder") {
    lines.push(`Hello ${partyDisplayName},`);
    lines.push("");
    lines.push(
      `This is a friendly reminder regarding your pending ${documentLabel.toLowerCase()} from ${businessName}.`
    );
  } else {
    lines.push(`Hello ${partyDisplayName},`);
    lines.push("");
    lines.push(`We are sharing your ${documentLabel.toLowerCase()} from ${businessName}.`);
  }

  lines.push("");
  lines.push(`Document no.: ${invoiceNumber}`);
  lines.push(`Date: ${input.invoiceDateLabel}`);
  if (input.dueDateLabel) {
    lines.push(`Due: ${input.dueDateLabel}`);
  }
  lines.push(`Total: ${input.totalAmount}`);
  lines.push(`Paid: ${input.paidAmount}`);
  lines.push(`${input.balanceLabel}: ${input.balanceAmount}`);
  lines.push("");
  lines.push(`— ${businessName}`);
  lines.push("");
  lines.push("This is an automated message. Please contact us if you have any questions.");

  return lines.join("\n");
}

function buildPartyInvoiceEmailHtml(input: PartyInvoiceTemplateInput): string {
  const title = documentTitle(input.kind, input.documentLabel);
  const intro =
    input.kind === "payment_reminder"
      ? `<p>This is a friendly reminder regarding your pending <strong>${escapeHtml(
          input.documentLabel.toLowerCase()
        )}</strong> from <strong>${escapeHtml(input.businessName)}</strong>.</p>`
      : `<p>We are sharing your <strong>${escapeHtml(
          input.documentLabel.toLowerCase()
        )}</strong> from <strong>${escapeHtml(input.businessName)}</strong>.</p>`;

  const dueRow = input.dueDateLabel
    ? `<tr><td style="padding:8px 0;color:#64748b;">Due</td><td style="padding:8px 0;text-align:right;font-weight:600;">${escapeHtml(
        input.dueDateLabel
      )}</td></tr>`
    : "";

  return `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8" /></head>
<body style="margin:0;font-family:'Segoe UI',system-ui,sans-serif;background:#f4f6fb;color:#0f172a;">
  <div style="max-width:600px;margin:0 auto;padding:24px;">
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;box-shadow:0 8px 24px rgba(15,23,42,0.06);">
      <div style="background:linear-gradient(135deg,#0f172a 0%,#1e3a5f 100%);padding:20px 24px;color:#fff;">
        <div style="font-size:11px;letter-spacing:0.14em;text-transform:uppercase;opacity:0.85;">${escapeHtml(
          input.businessName
        )}</div>
        <h1 style="margin:8px 0 0;font-size:20px;font-weight:700;">${escapeHtml(title)}</h1>
      </div>
      <div style="padding:24px;">
        <p style="margin:0 0 16px;font-size:16px;">Hello ${escapeHtml(input.partyDisplayName)},</p>
        ${intro}
        <table style="width:100%;border-collapse:collapse;margin:20px 0;font-size:14px;">
          <tr><td style="padding:8px 0;color:#64748b;">Document no.</td><td style="padding:8px 0;text-align:right;font-weight:600;">${escapeHtml(
            input.invoiceNumber
          )}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;">Date</td><td style="padding:8px 0;text-align:right;font-weight:600;">${escapeHtml(
            input.invoiceDateLabel
          )}</td></tr>
          ${dueRow}
          <tr><td style="padding:8px 0;color:#64748b;">Total</td><td style="padding:8px 0;text-align:right;font-weight:600;">${escapeHtml(
            input.totalAmount
          )}</td></tr>
          <tr><td style="padding:8px 0;color:#64748b;">Paid</td><td style="padding:8px 0;text-align:right;font-weight:600;">${escapeHtml(
            input.paidAmount
          )}</td></tr>
          <tr style="border-top:1px solid #e2e8f0;">
            <td style="padding:12px 0 8px;font-weight:600;">${escapeHtml(input.balanceLabel)}</td>
            <td style="padding:12px 0 8px;text-align:right;font-size:18px;font-weight:700;color:#1d4ed8;">${escapeHtml(
              input.balanceAmount
            )}</td></tr>
        </table>
        <p style="margin:20px 0 0;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:16px;">
          This is an automated email. Please reply to your usual contact at ${escapeHtml(
            input.businessName
          )} if you need assistance.
        </p>
      </div>
    </div>
  </div>
</body>
</html>`;
}

/** Subject + HTML for SMTP (payment reminder email). */
export function buildPartyInvoiceEmailMessage(input: PartyInvoiceTemplateInput): {
  subject: string;
  html: string;
} {
  return {
    subject: buildPartyInvoiceEmailSubject(
      input.kind,
      input.businessName,
      input.invoiceNumber,
      input.documentLabel
    ),
    html: buildPartyInvoiceEmailHtml(input),
  };
}

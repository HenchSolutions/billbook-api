import { escapeHtml } from "./shared.js";

export interface RegistrationNotifyEmailTemplateInput {
  registrantEmail: string;
  businessName: string;
  organizationCode: string;
  ownerName: string | null;
}

export function buildRegistrationNotifyEmail(input: RegistrationNotifyEmailTemplateInput): {
  subject: string;
  html: string;
} {
  const ownerLine = input.ownerName ? escapeHtml(input.ownerName) : "—";
  const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="UTF-8"></head>
      <body style="font-family: system-ui, sans-serif; color: #0f172a; line-height: 1.5;">
        <p>A new business has completed registration (email verified).</p>
        <ul>
          <li><strong>Business:</strong> ${escapeHtml(input.businessName)}</li>
          <li><strong>Owner:</strong> ${ownerLine}</li>
          <li><strong>Registrant email:</strong> ${escapeHtml(input.registrantEmail)}</li>
          <li><strong>Organization code:</strong> ${escapeHtml(input.organizationCode)}</li>
        </ul>
        <p style="font-size: 12px; color: #64748b;">This is an automated message from Billbook.</p>
      </body>
      </html>
    `;
  return { subject: "Billbook — New business registration", html };
}

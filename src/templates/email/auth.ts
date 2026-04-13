import { currentYear, escapeHtml } from "./shared.js";

export interface OtpEmailTemplateInput {
  otp: string;
  firstName?: string;
  expiresInMinutes?: number;
}

export interface WelcomeEmailTemplateInput {
  firstName?: string;
  businessName: string;
  organizationCode: string;
  appUrl?: string;
}

/** Email sent when an owner adds a team member (credentials vs linked account). */
export interface StaffInviteEmailTemplateInput {
  firstName?: string;
  businessName: string;
  organizationCode: string;
  /** Same as BillBook login email */
  loginEmail: string;
  /**
   * `credentials` — new user or reactivated staff; include password in body.
   * `linked_existing` — user already had an account; password unchanged (do not include password).
   */
  variant: "credentials" | "linked_existing";
  plainPassword?: string;
  appUrl?: string;
}

function otpEmailShell(
  bodyIntro: string,
  otp: string,
  expiryLine: string,
  footerNote: string
): string {
  const y = currentYear();
  return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #f8f9fa; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
          .content { background-color: #fff; padding: 30px; border: 1px solid #e9ecef; border-radius: 0 0 8px 8px; }
          .otp-box { background-color: #f8f9fa; padding: 20px; border-radius: 8px; text-align: center; margin: 20px 0; }
          .otp-code { font-size: 32px; font-weight: bold; letter-spacing: 8px; color: #2c3e50; }
          .footer { margin-top: 20px; font-size: 12px; color: #6c757d; border-top: 1px solid #e9ecef; padding-top: 20px; }
          h1 { color: #2c3e50; margin-top: 0; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="header">
            <h1>Billbook</h1>
          </div>
          <div class="content">
            ${bodyIntro}
            <div class="otp-box">
              <div class="otp-code">${escapeHtml(otp)}</div>
            </div>
            <p>This code will expire in <strong>${escapeHtml(String(expiryLine))}</strong>.</p>
            ${footerNote}
            <div class="footer">
              <p>© ${y} Billbook. All rights reserved.</p>
              <p>This is an automated email. Please do not reply.</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
}

export function buildSignupLoginOtpEmail(input: OtpEmailTemplateInput): {
  subject: string;
  html: string;
} {
  const firstName = input.firstName?.trim();
  const greeting = firstName ? escapeHtml(firstName) : "User";
  const minutes = input.expiresInMinutes ?? 10;
  const html = otpEmailShell(
    `<p>Hello ${greeting},</p><p>Your verification code is:</p>`,
    input.otp,
    `${minutes} minutes`,
    `<p>If you didn't request this code, please ignore this email. Your account security is important to us.</p>`
  );
  return { subject: "Your Billbook Verification Code", html };
}

export function buildPasswordResetOtpEmail(input: OtpEmailTemplateInput): {
  subject: string;
  html: string;
} {
  const firstName = input.firstName?.trim();
  const greeting = firstName ? escapeHtml(firstName) : "User";
  const minutes = input.expiresInMinutes ?? 10;
  const html = otpEmailShell(
    `<p>Hello ${greeting},</p><p>Your password reset code is:</p>`,
    input.otp,
    `${minutes} minutes`,
    `<p>If you didn't request a password reset, you can ignore this email.</p>`
  );
  return { subject: "Your Billbook Password Reset Code", html };
}

export function buildWelcomeEmail(input: WelcomeEmailTemplateInput): {
  subject: string;
  html: string;
} {
  const firstName = input.firstName?.trim();
  const greeting = firstName ? escapeHtml(firstName) : "User";
  const businessName = escapeHtml(input.businessName);
  const orgCode = escapeHtml(input.organizationCode);
  const appUrl = input.appUrl?.trim() || process.env.APP_URL?.trim() || "https://billbook.app";
  const y = currentYear();

  const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { margin: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f6fb; color: #0f172a; }
          .container { max-width: 640px; margin: 0 auto; padding: 24px; }
          .card { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08); }
          .header { background: linear-gradient(135deg, #0f172a 0%, #1e2a4a 100%); padding: 28px 32px; color: #ffffff; }
          .brand { font-size: 14px; letter-spacing: 0.2em; text-transform: uppercase; color: #cbd5f5; }
          .title { margin: 8px 0 0 0; font-size: 24px; font-weight: 700; }
          .content { padding: 28px 32px; }
          .lead { font-size: 16px; margin: 0 0 16px 0; color: #1f2937; }
          .org-code-box { background: #eef2ff; border: 1px solid #e0e7ff; padding: 16px 18px; border-radius: 12px; margin: 20px 0; }
          .org-code-label { color: #475569; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 600; }
          .org-code { font-size: 20px; font-weight: 700; color: #1d4ed8; font-family: "SFMono-Regular", Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; }
          .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 18px 0 8px 0; }
          .chip { padding: 10px 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; font-size: 13px; color: #334155; }
          .cta-button { display: inline-block; background-color: #1e3a8a; color: #ffffff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: 600; margin: 18px 0 6px 0; }
          .footer { margin-top: 24px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 16px; }
          @media (max-width: 600px) { .grid { grid-template-columns: 1fr; } }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="card">
            <div class="header">
              <div class="brand">Billbook</div>
              <div class="title">Welcome aboard</div>
            </div>
            <div class="content">
              <p class="lead">Hello ${greeting},</p>
              <p class="lead">Your business <strong>"${businessName}"</strong> is ready. Here is your organization code to invite your team.</p>

              <div class="org-code-box">
                <div class="org-code-label">Organization Code</div>
                <div class="org-code">${orgCode}</div>
                <p style="font-size: 12px; color: #64748b; margin: 8px 0 0 0;">Share this code with teammates to join your workspace.</p>
              </div>

              <div class="grid">
                <div class="chip">Create invoices in minutes</div>
                <div class="chip">Track payments and receivables</div>
                <div class="chip">Manage items & inventory</div>
                <div class="chip">Export GST-ready reports</div>
              </div>

              <a href="${escapeHtml(appUrl)}" class="cta-button">Go to Dashboard</a>

              <div class="footer">
                <p>© ${y} Billbook. All rights reserved.</p>
                <p>This is an automated email. Please do not reply.</p>
              </div>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

  return { subject: "Welcome to Billbook!", html };
}

export function buildStaffInviteEmail(input: StaffInviteEmailTemplateInput): {
  subject: string;
  html: string;
} {
  const firstName = input.firstName?.trim();
  const greeting = firstName ? escapeHtml(firstName) : "there";
  const businessName = escapeHtml(input.businessName);
  const orgCode = escapeHtml(input.organizationCode);
  const loginEmail = escapeHtml(input.loginEmail);
  const appUrl = input.appUrl?.trim() || process.env.APP_URL?.trim() || "https://billbook.app";
  const y = currentYear();

  const credentialRows =
    input.variant === "credentials" && input.plainPassword != null && input.plainPassword !== ""
      ? `
              <table style="width:100%; border-collapse:collapse; margin:16px 0;">
                <tr><td style="padding:10px 0; color:#64748b; font-size:12px; text-transform:uppercase; letter-spacing:0.06em;">Login email</td></tr>
                <tr><td style="padding:8px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; font-family:monospace; font-size:15px;">${loginEmail}</td></tr>
                <tr><td style="padding:10px 0; color:#64748b; font-size:12px; text-transform:uppercase; letter-spacing:0.06em;">Password</td></tr>
                <tr><td style="padding:8px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; font-family:monospace; font-size:15px;">${escapeHtml(input.plainPassword)}</td></tr>
              </table>
              <p style="font-size:13px; color:#b45309; background:#fffbeb; border:1px solid #fde68a; border-radius:10px; padding:12px 14px;">For security, change this password after first login (Forgot password on the login page).</p>
            `
      : `
              <table style="width:100%; border-collapse:collapse; margin:16px 0;">
                <tr><td style="padding:10px 0; color:#64748b; font-size:12px; text-transform:uppercase; letter-spacing:0.06em;">Login email</td></tr>
                <tr><td style="padding:8px 14px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; font-family:monospace; font-size:15px;">${loginEmail}</td></tr>
              </table>
              <p style="font-size:14px; color:#334155;">Use your <strong>existing BillBook password</strong> for this email. If you forgot it, use Forgot password on the login page with this organization code.</p>
            `;

  const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { margin: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f6fb; color: #0f172a; }
          .container { max-width: 640px; margin: 0 auto; padding: 24px; }
          .card { background: #ffffff; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.08); }
          .header { background: linear-gradient(135deg, #0f172a 0%, #1e2a4a 100%); padding: 28px 32px; color: #ffffff; }
          .brand { font-size: 14px; letter-spacing: 0.2em; text-transform: uppercase; color: #cbd5f5; }
          .title { margin: 8px 0 0 0; font-size: 22px; font-weight: 700; }
          .content { padding: 28px 32px; }
          .lead { font-size: 16px; margin: 0 0 12px 0; color: #1f2937; }
          .org-code-box { background: #eef2ff; border: 1px solid #e0e7ff; padding: 16px 18px; border-radius: 12px; margin: 20px 0; }
          .org-code-label { color: #475569; font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; font-weight: 600; }
          .org-code { font-size: 20px; font-weight: 700; color: #1d4ed8; font-family: "SFMono-Regular", Menlo, Monaco, Consolas, monospace; }
          .steps { margin: 18px 0; padding-left: 18px; color: #334155; font-size: 14px; line-height: 1.6; }
          .cta-button { display: inline-block; background-color: #1e3a8a; color: #ffffff; padding: 12px 20px; border-radius: 10px; text-decoration: none; font-weight: 600; margin: 18px 0 6px 0; }
          .footer { margin-top: 24px; font-size: 12px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 16px; }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="card">
            <div class="header">
              <div class="brand">Billbook</div>
              <div class="title">You've been added to a team</div>
            </div>
            <div class="content">
              <p class="lead">Hello ${greeting},</p>
              <p class="lead"><strong>${businessName}</strong> has added you as a team member. Use the details below to sign in to BillBook.</p>

              <div class="org-code-box">
                <div class="org-code-label">Organization code</div>
                <div class="org-code">${orgCode}</div>
                <p style="font-size: 12px; color: #64748b; margin: 8px 0 0 0;">Enter this on the login screen together with your email and password.</p>
              </div>

              ${credentialRows}

              <p style="font-size:14px; color:#334155; margin-top:20px;"><strong>How to sign in</strong></p>
              <ol class="steps">
                <li>Open BillBook and go to login.</li>
                <li>Enter your <strong>organization code</strong>, <strong>email</strong>, and <strong>password</strong>.</li>
                <li>We will email you a <strong>one-time code (OTP)</strong> — enter it to complete login.</li>
              </ol>

              <a href="${escapeHtml(appUrl)}" class="cta-button">Open BillBook</a>

              <div class="footer">
                <p>© ${y} Billbook. All rights reserved.</p>
                <p>This is an automated email. Please do not reply.</p>
              </div>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

  return { subject: `You're invited to ${input.businessName} on BillBook`, html };
}

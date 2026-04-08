import nodemailer, { type Transporter } from "nodemailer";

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Email service for sending OTP, welcome, and alert emails.
 * Configure SMTP settings in .env:
 * - SMTP_HOST
 * - SMTP_PORT
 * - SMTP_USER
 * - SMTP_PASSWORD
 * - MAIL_FROM_ADDRESS
 */

interface SendOtpEmailOptions {
  email: string;
  otp: string;
  firstName?: string;
  expiresInMinutes?: number;
}

interface SendWelcomeEmailOptions {
  email: string;
  firstName?: string;
  businessName: string;
  organizationCode: string;
}

interface SendRegistrationNotifyEmailOptions {
  notifyEmail: string;
  registrantEmail: string;
  businessName: string;
  organizationCode: string;
  ownerName: string | null;
}

interface SendLowStockAlertOptions {
  email: string;
  itemName: string;
  currentStock: string;
  /** Minimum stock level configured for the item (reorder / alert level). */
  minimumStock: string;
  businessName?: string;
}

export class EmailService {
  private transporter: Transporter | null = null;

  private getRequiredEnv(name: string): string {
    const value = process.env[name];
    if (!value || value.trim() === "") {
      throw new Error(`${name} is required for email delivery`);
    }
    return value;
  }

  private getTransporter(): Transporter {
    if (this.transporter) {
      return this.transporter;
    }

    const host = this.getRequiredEnv("SMTP_HOST");
    const portRaw = process.env.SMTP_PORT || "587";
    const port = Number.parseInt(portRaw, 10);

    if (Number.isNaN(port)) {
      throw new Error("SMTP_PORT must be a valid number");
    }

    const user = this.getRequiredEnv("SMTP_USER");
    const pass = this.getRequiredEnv("SMTP_PASSWORD");
    const secure = (process.env.SMTP_SECURE || "false").toLowerCase() === "true";

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: {
        user,
        pass,
      },
    });

    return this.transporter;
  }

  /**
   * Send OTP email for signup or login
   */
  async sendOtpEmail(options: SendOtpEmailOptions): Promise<void> {
    const { email, otp, firstName, expiresInMinutes = 10 } = options;

    const subject = "Your Billbook Verification Code";
    const htmlContent = `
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
            <p>Hello ${firstName ? firstName : "User"},</p>

            <p>Your verification code is:</p>

            <div class="otp-box">
              <div class="otp-code">${otp}</div>
            </div>

            <p>This code will expire in <strong>${expiresInMinutes} minutes</strong>.</p>

            <p>If you didn't request this code, please ignore this email. Your account security is important to us.</p>

            <div class="footer">
              <p>© ${new Date().getFullYear()} Billbook. All rights reserved.</p>
              <p>This is an automated email. Please do not reply.</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail({
      to: email,
      subject,
      html: htmlContent,
    });
  }

  /**
   * Send OTP email for password reset (forgot password).
   */
  async sendPasswordResetOtpEmail(options: SendOtpEmailOptions): Promise<void> {
    const { email, otp, firstName, expiresInMinutes = 10 } = options;

    const subject = "Your Billbook Password Reset Code";
    const htmlContent = `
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
            <p>Hello ${firstName ? firstName : "User"},</p>

            <p>Your password reset code is:</p>

            <div class="otp-box">
              <div class="otp-code">${otp}</div>
            </div>

            <p>This code will expire in <strong>${expiresInMinutes} minutes</strong>.</p>

            <p>If you didn't request a password reset, you can ignore this email.</p>

            <div class="footer">
              <p>© ${new Date().getFullYear()} Billbook. All rights reserved.</p>
              <p>This is an automated email. Please do not reply.</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail({
      to: email,
      subject,
      html: htmlContent,
    });
  }

  /**
   * Send welcome email after successful signup
   */
  async sendWelcomeEmail(options: SendWelcomeEmailOptions): Promise<void> {
    const { email, firstName, businessName, organizationCode } = options;

    const subject = "Welcome to Billbook!";
    const htmlContent = `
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
              <p class="lead">Hello ${firstName ? firstName : "User"},</p>
              <p class="lead">Your business <strong>"${businessName}"</strong> is ready. Here is your organization code to invite your team.</p>

              <div class="org-code-box">
                <div class="org-code-label">Organization Code</div>
                <div class="org-code">${organizationCode}</div>
                <p style="font-size: 12px; color: #64748b; margin: 8px 0 0 0;">Share this code with teammates to join your workspace.</p>
              </div>

              <div class="grid">
                <div class="chip">Create invoices in minutes</div>
                <div class="chip">Track payments and receivables</div>
                <div class="chip">Manage items & inventory</div>
                <div class="chip">Export GST-ready reports</div>
              </div>

              <a href="${process.env.APP_URL || "https://billbook.app"}" class="cta-button">Go to Dashboard</a>

              <div class="footer">
                <p>© ${new Date().getFullYear()} Billbook. All rights reserved.</p>
                <p>This is an automated email. Please do not reply.</p>
              </div>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    await this.sendEmail({
      to: email,
      subject,
      html: htmlContent,
    });
  }

  /**
   * Internal notification: new business registered after email verification (OTP signup).
   */
  async sendRegistrationNotifyEmail(options: SendRegistrationNotifyEmailOptions): Promise<void> {
    const { notifyEmail, registrantEmail, businessName, organizationCode, ownerName } = options;
    const subject = "Billbook — New business registration";
    const ownerLine = ownerName ? escapeHtml(ownerName) : "—";
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="UTF-8"></head>
      <body style="font-family: system-ui, sans-serif; color: #0f172a; line-height: 1.5;">
        <p>A new business has completed registration (email verified).</p>
        <ul>
          <li><strong>Business:</strong> ${escapeHtml(businessName)}</li>
          <li><strong>Owner:</strong> ${ownerLine}</li>
          <li><strong>Registrant email:</strong> ${escapeHtml(registrantEmail)}</li>
          <li><strong>Organization code:</strong> ${escapeHtml(organizationCode)}</li>
        </ul>
        <p style="font-size: 12px; color: #64748b;">This is an automated message from Billbook.</p>
      </body>
      </html>
    `;
    await this.sendEmail({ to: notifyEmail, subject, html: htmlContent });
  }

  /**
   * Send low stock alert email to business owner.
   */
  async sendLowStockAlertEmail(options: SendLowStockAlertOptions): Promise<void> {
    const { email, itemName, currentStock, minimumStock, businessName } = options;
    const subject = "Billbook – Low stock alert";
    const context = businessName ? ` for ${businessName}` : "";
    const htmlContent = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; color: #333; }
          .container { max-width: 600px; margin: 0 auto; padding: 20px; }
          .header { background-color: #f8f9fa; padding: 20px; border-radius: 8px 8px 0 0; text-align: center; }
          .content { background-color: #fff; padding: 30px; border: 1px solid #e9ecef; border-radius: 0 0 8px 8px; }
          .alert-box { background-color: #fff3cd; border: 1px solid #ffc107; padding: 16px; border-radius: 8px; margin: 16px 0; }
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
            <p>Hello,</p>
            <p>This is a low stock alert${context}.</p>
            <div class="alert-box">
              <strong>${escapeHtml(itemName)}</strong><br>
              Current stock: <strong>${escapeHtml(currentStock)}</strong><br>
              Minimum stock: <strong>${escapeHtml(minimumStock)}</strong>
            </div>
            <p>Consider restocking this item to avoid running out.</p>
            <div class="footer">
              <p>© ${new Date().getFullYear()} Billbook. This is an automated email. Please do not reply.</p>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;
    await this.sendEmail({ to: email, subject, html: htmlContent });
  }

  /**
   * Generic email sending method via SMTP.
   */
  private async sendEmail(options: { to: string; subject: string; html: string }): Promise<void> {
    const from = this.getRequiredEnv("MAIL_FROM_ADDRESS");
    const transporter = this.getTransporter();

    await transporter.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      html: options.html,
    });
  }
}

export const emailService = new EmailService();

import nodemailer, { type Transporter } from "nodemailer";
import {
  buildLowStockAlertEmail,
  buildPasswordResetOtpEmail,
  buildRegistrationNotifyEmail,
  buildSignupLoginOtpEmail,
  buildStaffInviteEmail,
  buildWelcomeEmail,
  type LowStockAlertEmailTemplateInput,
  type OtpEmailTemplateInput,
  type RegistrationNotifyEmailTemplateInput,
  type StaffInviteEmailTemplateInput,
  type WelcomeEmailTemplateInput,
} from "../templates/email/index.js";

/**
 * SMTP transport for Billbook. HTML bodies are built in `src/templates/email/`.
 *
 * Configure via .env:
 * - SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_SECURE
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
  minimumStock: string;
  businessName?: string;
}

interface SendStaffInviteEmailOptions {
  to: string;
  input: StaffInviteEmailTemplateInput;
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
   * Send any pre-rendered HTML (e.g. from `templates/email`).
   */
  async sendRenderedEmail(options: { to: string; subject: string; html: string }): Promise<void> {
    const from = this.getRequiredEnv("MAIL_FROM_ADDRESS");
    const transporter = this.getTransporter();

    await transporter.sendMail({
      from,
      to: options.to,
      subject: options.subject,
      html: options.html,
    });
  }

  async sendOtpEmail(options: SendOtpEmailOptions): Promise<void> {
    const input: OtpEmailTemplateInput = {
      otp: options.otp,
      firstName: options.firstName,
      expiresInMinutes: options.expiresInMinutes,
    };
    const { subject, html } = buildSignupLoginOtpEmail(input);
    await this.sendRenderedEmail({ to: options.email, subject, html });
  }

  async sendPasswordResetOtpEmail(options: SendOtpEmailOptions): Promise<void> {
    const input: OtpEmailTemplateInput = {
      otp: options.otp,
      firstName: options.firstName,
      expiresInMinutes: options.expiresInMinutes,
    };
    const { subject, html } = buildPasswordResetOtpEmail(input);
    await this.sendRenderedEmail({ to: options.email, subject, html });
  }

  async sendWelcomeEmail(options: SendWelcomeEmailOptions): Promise<void> {
    const input: WelcomeEmailTemplateInput = {
      firstName: options.firstName,
      businessName: options.businessName,
      organizationCode: options.organizationCode,
    };
    const { subject, html } = buildWelcomeEmail(input);
    await this.sendRenderedEmail({ to: options.email, subject, html });
  }

  async sendRegistrationNotifyEmail(options: SendRegistrationNotifyEmailOptions): Promise<void> {
    const input: RegistrationNotifyEmailTemplateInput = {
      registrantEmail: options.registrantEmail,
      businessName: options.businessName,
      organizationCode: options.organizationCode,
      ownerName: options.ownerName,
    };
    const { subject, html } = buildRegistrationNotifyEmail(input);
    await this.sendRenderedEmail({ to: options.notifyEmail, subject, html });
  }

  async sendLowStockAlertEmail(options: SendLowStockAlertOptions): Promise<void> {
    const input: LowStockAlertEmailTemplateInput = {
      itemName: options.itemName,
      currentStock: options.currentStock,
      minimumStock: options.minimumStock,
      businessName: options.businessName,
    };
    const { subject, html } = buildLowStockAlertEmail(input);
    await this.sendRenderedEmail({ to: options.email, subject, html });
  }

  /** Notifies a new or linked staff member with org code and login instructions (includes password when owner set one). */
  async sendStaffInviteEmail(options: SendStaffInviteEmailOptions): Promise<void> {
    const { subject, html } = buildStaffInviteEmail(options.input);
    await this.sendRenderedEmail({ to: options.to, subject, html });
  }
}

export const emailService = new EmailService();

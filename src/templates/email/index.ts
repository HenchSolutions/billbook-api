/**
 * Central place for Billbook transactional email HTML (and related plain-text where paired).
 * Transport lives in `utils/email.ts` (nodemailer).
 * PDF documents (invoice HTML, react-pdf styles) live under `templates/pdf/`.
 */

export { buildLowStockAlertEmail, type LowStockAlertEmailTemplateInput } from "./alerts.js";
export {
  buildPasswordResetOtpEmail,
  buildSignupLoginOtpEmail,
  buildStaffInviteEmail,
  buildWelcomeEmail,
  type OtpEmailTemplateInput,
  type StaffInviteEmailTemplateInput,
  type WelcomeEmailTemplateInput,
} from "./auth.js";
export {
  buildRegistrationNotifyEmail,
  type RegistrationNotifyEmailTemplateInput,
} from "./internal.js";
export {
  buildPartyInvoiceEmailMessage,
  buildPartyInvoicePlainText,
  type PartyInvoiceNotifyKind,
  type PartyInvoiceTemplateInput,
} from "./party-invoice.js";

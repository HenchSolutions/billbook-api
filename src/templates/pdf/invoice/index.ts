/**
 * Invoice **HTML/CSS** Handlebars sources and AI conversion reference text.
 *
 * - **Stored documents:** The API renders HTML (see `utils/invoice-pdf-html.ts`), optionally uploads it,
 *   and returns a download URL. Final PDF generation can stay on the **frontend** (print-to-PDF, etc.).
 * - **Other PDF styles** (react-pdf): `../receipt/styles.ts`, `../payment-voucher/styles.ts`,
 *   `../party-statement/styles.ts`. **Email:** `templates/email/`.
 */

export { INVOICE_TEMPLATE_PAYLOAD_REFERENCE } from "./ai-payload-reference.js";
export { DEFAULT_INVOICE_CSS_TEMPLATE } from "./default-css.template.js";
export { DEFAULT_INVOICE_HTML_TEMPLATE } from "./default-html.template.js";

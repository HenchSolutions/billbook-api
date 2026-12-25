/**
 * Canonical Handlebars variable list for AI invoice-template conversion (`invoice-template-ai.service`).
 * Keep in sync with `buildTemplatePayload` in `utils/invoice-pdf-html.ts`. Lives under `templates/pdf/invoice/`.
 */
export const INVOICE_TEMPLATE_PAYLOAD_REFERENCE = `
AVAILABLE VARIABLES (all money and date values are pre-formatted strings — NEVER add helpers):
  documentTitle  ← dynamic: "Tax Invoice" / "Invoice" (sale) | "Purchase Invoice" | "Credit Note" | "Purchase Return" — NEVER hardcode
  sourceInvoice.{number, date}  ← returns only: the bill returned against, use {{#if sourceInvoice}}
  invoiceNumber
  invoiceDate ("1 Apr 2026"), dueDate
  isPaid:bool, isPurchaseDoc:bool, isReturnDoc:bool (credit note / purchase return: no due date)

  business.{name, website, gstinOrDash, contactOrDash, addressOrDash, logoUrl, signatureUrl, showAddressInHeader}
    logoUrl / signatureUrl = absolute URLs (signed when stored as bucket paths) when rendered; null/empty when unset — use {{#if business.logoUrl}} / {{#if business.signatureUrl}}
    showAddressInHeader:bool — when true, duplicate one-line address in header is intended (Bill From still has full block)
    website = URL string from business profile (empty if unset) — use {{#if business.website}}…{{/if}} for footer/header links; NEVER leave a hardcoded https:// URL from the uploaded design

  PARTY CARDS — pre-swapped per invoice type, always use these, NEVER hardcode "Supplier"/"Customer"/"Bill To":
  fromCard.{title, name, gstinOrDash, contactOrDash, addressOrDash}
    title = "Bill From" (dynamic label, auto-adapts to invoice type)
  toCard.{title, name, gstinOrDash, contactOrDash, addressOrDash}
    title = "Bill To"   (dynamic label, auto-adapts to invoice type)

  TYPE-GATED SECTIONS — only include these in output if source already has them (see rule 8):
  showShipping:bool   — gate ALL shipping content behind {{#if showShipping}}
  showPurchaseMeta:bool — gate purchase-reference fields behind {{#if showPurchaseMeta}}
  showPaymentBankDetails:bool — SALE_INVOICE payment / bank remittance block; gate behind {{#if showPaymentBankDetails}}
  paymentBankTitle — heading for the bank section (e.g. saved account label or "Bank details for payment")
  paymentBankLines — array of preformatted strings; use {{#each paymentBankLines}}<div>{{this}}</div>{{/each}}
  shipping.{name, gstinOrDash, contactOrDash, addressOrDash}
  purchaseMeta.{originalBillNumber, originalBillDate, paymentTermsDays}

  items[].{serialNumber, name, quantity, unitPrice, discountPercent, taxableAmount, taxAmount, lineTotal, codeLine, batchLabel, hsnCode, sacCode}
    taxableAmount = pre-GST line base; lineTotal = that line's amount including GST (not the same as DB line_total column name)
    serialNumber = 1-based row number (integer) — use {{serialNumber}} for S.No. column, NEVER {{inc @index}}
    codeLine = pre-built "HSN: X   SAC: Y" composite string — use {{#if codeLine}}<small>{{codeLine}}</small>{{/if}}
  lineItemsTaxableSum — sum of line taxable (before invoice-level discount); taxableValue — same as invoices.sub_total (after all discounts, before GST total)
  hasInvoiceLevelDiscount:bool, showInvoicePercentDiscount:bool, showInvoiceFixedDiscount:bool
  invoiceDiscountPercentAmount (rupee value of % discount), discountFixedAmount (formatted fixed discount)
  subTotal (same as taxableValue, formatted), discountAmount, discountPercent, totalTax
  showRoundOff:bool — gate round-off row behind {{#if showRoundOff}}; roundOffAmount
  totalAmount, paidAmount, balanceDue
  hasNotes:bool, notesHtml (escaped text with <br /> for newlines), notes (raw string)
  taxSummary.cgst.{rate,rateSuffix,amount}, taxSummary.sgst.{rate,rateSuffix,amount}, taxSummary.igst.{rate,rateSuffix,amount}
    rate = numeric string e.g. "2.50"; rateSuffix = "%" — always render as {{taxSummary.cgst.rate}}{{taxSummary.cgst.rateSuffix}}`.trim();

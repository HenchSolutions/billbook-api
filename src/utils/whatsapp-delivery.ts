/**
 * WhatsApp outbound — placeholder until a provider (Cloud API, Twilio, etc.) is configured.
 * Callers should treat `skipped` as success for persistence/idempotency; UI can surface `reason`.
 */

export type WhatsAppInvoiceNotifyResult = {
  status: "skipped";
  reason: "INTEGRATION_PENDING";
  /** Same text that a future provider would send (for logs / previews). */
  messageBody: string;
  toPhone: string;
};

/**
 * Stub: does not call any external API. Replace implementation when credentials exist.
 */
export async function sendPartyInvoiceWhatsAppStub(options: {
  toPhone: string;
  messageBody: string;
}): Promise<WhatsAppInvoiceNotifyResult> {
  const toPhone = options.toPhone.trim();
  return {
    status: "skipped",
    reason: "INTEGRATION_PENDING",
    messageBody: options.messageBody,
    toPhone,
  };
}

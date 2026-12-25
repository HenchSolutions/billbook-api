import { config } from "../../config.js";
import {
  DEFAULT_INVOICE_CSS_TEMPLATE,
  DEFAULT_INVOICE_HTML_TEMPLATE,
  INVOICE_TEMPLATE_PAYLOAD_REFERENCE,
} from "../../templates/pdf/invoice/index.js";

export interface AiTemplateTransformInput {
  sourceHtml: string;
}

export interface AiTemplateTransformOutput {
  html: string;
  css: string;
  aiNotes: string;
  placeholderManifest: {
    requiredKeys: string[];
    optionalKeys: string[];
    detectedTokens: string[];
    validationWarnings: string[];
    validationErrors: string[];
    disallowedExpressions: string[];
    qualityScore: number;
    selectedModel: string;
    modelAttempts: Array<{
      model: string;
      stage: "transform" | "repair";
      status: "success" | "error";
      latencyMs: number;
      qualityScore?: number;
      errors?: string[];
    }>;
  };
}

const REQUIRED_TEMPLATE_KEYS = [
  "invoiceNumber",
  "invoiceDate",
  "dueDate",
  "fromCard.name",
  "toCard.name",
  "items",
  "totalAmount",
  "balanceDue",
];

const OPTIONAL_TEMPLATE_KEYS = [
  "business.gstinOrDash",
  "taxSummary",
  "notes",
  "isPaid",
  "roundOffAmount",
  "showPaymentBankDetails",
  "paymentBankTitle",
  "paymentBankLines",
];

interface AiTemplateResult {
  html: string;
  css: string;
  notes: string;
  mappingSummary?: string;
}

interface ModelAttempt {
  model: string;
  stage: "transform" | "repair";
  status: "success" | "error";
  latencyMs: number;
  qualityScore?: number;
  errors?: string[];
}

const ALLOWED_BLOCK_HELPERS = new Set(["if", "each", "unless"]);
const ALLOWED_SPECIAL_EXPRESSIONS = new Set(["else"]);
/** Mustache helpers allowed as `{{helperName some.path}}` / `(helperName some.path)` subexpressions. */
const ALLOWED_MUSTACHE_HELPERS = new Set(["splitLines"]);

function templateDebugLog(message: string, data?: Record<string, unknown>) {
  if (!config.invoiceTemplateDebugLogs) return;
  if (data) {
    console.info(`[invoice-template-ai] ${message}`, data);
    return;
  }
  console.info(`[invoice-template-ai] ${message}`);
}

function extractTokens(html: string): string[] {
  const out = new Set<string>();
  const expressions = [...html.matchAll(/\{\{\{?([\s\S]*?)\}?\}\}/g)].map((m) =>
    (m[1] ?? "").trim()
  );

  for (const expr of expressions) {
    if (!expr) continue;
    const parts = expr.split(/\s+/).filter(Boolean);
    const first = parts[0] ?? "";
    if (!first) continue;

    // Collect direct token/path usage.
    if (/^[#/]?[a-zA-Z0-9._@]+$/.test(first)) {
      out.add(first);
    }

    // Capture primary path inside block helpers, e.g. {{#each items}} => items
    if ((first === "#each" || first === "#if" || first === "#unless") && parts[1]) {
      const helperArg = parts[1].trim();
      if (/^[a-zA-Z0-9._@]+$/.test(helperArg)) {
        out.add(helperArg);
      }
    }
  }

  return [...out];
}

function validateTemplate(html: string): {
  warnings: string[];
  errors: string[];
  disallowedExpressions: string[];
  qualityScore: number;
  detectedTokens: string[];
} {
  const warnings: string[] = [];
  const errors: string[] = [];
  const disallowedExpressions: string[] = [];
  const tokens = extractTokens(html);
  const hasItemsLoop =
    /\{\{\s*#each\s+items\s*\}\}/.test(html) && /\{\{\s*\/each\s*\}\}/.test(html);
  if (!hasItemsLoop) {
    warnings.push("Template is missing `{{#each items}} ... {{/each}}` loop for line items.");
  }
  for (const key of REQUIRED_TEMPLATE_KEYS) {
    const root = key.split(".")[0];
    const exact = tokens.includes(key);
    const rootSeen = tokens.includes(root) || tokens.some((t) => t.startsWith(`${root}.`));
    if (!exact && !rootSeen) {
      warnings.push(`Missing required placeholder coverage for '${key}'.`);
    }
  }
  if (!/\{\{\s*totalAmount\s*\}\}/.test(html)) {
    warnings.push("Template does not include total amount placeholder.");
  }

  // Type-adaptive section checks — warn only when a section is used but not gated.
  const hasShowShippingGuard = /\{\{\s*#if\s+showShipping\s*\}\}/.test(html);
  const hasShowPurchaseMetaGuard = /\{\{\s*#if\s+showPurchaseMeta\s*\}\}/.test(html);
  const hasShowPaymentBankGuard = /\{\{\s*#if\s+showPaymentBankDetails\s*\}\}/.test(html);
  const usesShippingFields = tokens.some((t) => t === "shipping" || t.startsWith("shipping."));
  const usesPurchaseMetaFields = tokens.some(
    (t) => t === "purchaseMeta" || t.startsWith("purchaseMeta.")
  );
  const usesPaymentBankFields = tokens.some(
    (t) => t === "paymentBankLines" || t === "paymentBankTitle" || t === "showPaymentBankDetails"
  );

  if (usesShippingFields && !hasShowShippingGuard) {
    warnings.push(
      "Missing {{#if showShipping}} block — shipping address will always render regardless of invoice type."
    );
  }
  if (usesPurchaseMetaFields && !hasShowPurchaseMetaGuard) {
    warnings.push(
      "Missing {{#if showPurchaseMeta}} block — purchase reference fields will never appear on purchase invoices."
    );
  }
  if (usesPaymentBankFields && !hasShowPaymentBankGuard) {
    warnings.push(
      "Missing {{#if showPaymentBankDetails}} block — bank / remittance lines should be gated (shown on SALE_INVOICE only)."
    );
  }
  if (!tokens.includes("fromCard.title") && !tokens.includes("toCard.title")) {
    warnings.push(
      "Party section headings appear hardcoded — use {{fromCard.title}} and {{toCard.title}} so labels adapt to invoice type."
    );
  }
  if (!/\{\{\s*documentTitle\s*\}\}/.test(html)) {
    warnings.push(
      "Document type heading appears hardcoded — use {{documentTitle}} so it adapts (Invoice / Purchase Invoice / Credit Note)."
    );
  }

  // Enforce a restricted Handlebars surface to avoid runtime surprises.
  const expressions = [...html.matchAll(/\{\{\{?([\s\S]*?)\}?\}\}/g)].map((m) =>
    (m[1] ?? "").trim()
  );
  for (const expr of expressions) {
    if (!expr) continue;
    const exprParts = expr.split(/\s+/).filter(Boolean);
    const first = exprParts[0] ?? "";
    if (first.startsWith("!")) continue;
    if (ALLOWED_SPECIAL_EXPRESSIONS.has(first)) continue;
    if (first.startsWith("#")) {
      const helper = first.slice(1);
      if (!ALLOWED_BLOCK_HELPERS.has(helper)) {
        disallowedExpressions.push(expr);
      }
      continue;
    }
    if (first.startsWith("/")) {
      const closer = first.slice(1);
      if (!ALLOWED_BLOCK_HELPERS.has(closer)) {
        disallowedExpressions.push(expr);
      }
      continue;
    }
    const simplePath = /^[a-zA-Z0-9_.]+$/;
    const allowedMetaVars = new Set(["@index", "@first", "@last", "@key", "@root"]);
    if (allowedMetaVars.has(first)) continue;
    if (!simplePath.test(first)) {
      disallowedExpressions.push(expr);
    } else if (exprParts.length > 1) {
      if (
        exprParts.length === 2 &&
        ALLOWED_MUSTACHE_HELPERS.has(first) &&
        simplePath.test(exprParts[1] ?? "")
      ) {
        continue;
      }
      // Multiple tokens with a plain word first = helper call with arguments (e.g. {{inc @index}})
      disallowedExpressions.push(expr);
    }
  }
  if (disallowedExpressions.length > 0) {
    errors.push(
      `Template uses unsupported Handlebars expressions: ${disallowedExpressions.slice(0, 8).join(", ")}`
    );
  }

  // Type-adaptive section warnings are per rule 8: those blocks are intentionally omitted when
  // not present in the source template. Do NOT deduct from the quality score for them.
  const TYPE_ADAPTIVE_WARNING_PATTERNS = [
    "showShipping",
    "showPurchaseMeta",
    "showPaymentBankDetails",
    "fromCard.title",
    "toCard.title",
    "documentTitle",
  ];
  const scoreDeductingWarnings = warnings.filter(
    (w) => !TYPE_ADAPTIVE_WARNING_PATTERNS.some((p) => w.includes(p))
  );

  let score = 100;
  score -= scoreDeductingWarnings.length * 12;
  if (!hasItemsLoop) score -= 15;
  score -= errors.length * 20;
  if (score < 0) score = 0;
  return { warnings, errors, disallowedExpressions, qualityScore: score, detectedTokens: tokens };
}

function normalizeAiResult(candidate: AiTemplateResult | null): AiTemplateResult {
  if (!candidate || !candidate.html?.trim()) {
    return {
      html: DEFAULT_INVOICE_HTML_TEMPLATE,
      css: DEFAULT_INVOICE_CSS_TEMPLATE,
      notes: "AI response was empty or invalid. Applied safe default invoice template.",
      mappingSummary: "Fallback template applied.",
    };
  }
  const html = candidate.html.trim();
  const css = (candidate.css ?? "").trim() || DEFAULT_INVOICE_CSS_TEMPLATE;
  if (!html.includes("{{") || !html.includes("}}")) {
    return {
      html: DEFAULT_INVOICE_HTML_TEMPLATE,
      css: DEFAULT_INVOICE_CSS_TEMPLATE,
      notes:
        "AI output did not include template placeholders. Applied safe default invoice template for backend compatibility.",
      mappingSummary: "Fallback template applied because placeholders were missing.",
    };
  }
  const bodyOnly = !/<html[\s>]/i.test(html) && !/<body[\s>]/i.test(html);
  if (bodyOnly) {
    return {
      html: `<!doctype html><html lang="en"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><title>{{documentTitle}} - {{invoiceNumber}}</title><style>{{{styles}}}</style></head><body>${html}</body></html>`,
      css,
      notes: candidate.notes || "AI template normalized into full HTML document shell.",
      mappingSummary: candidate.mappingSummary,
    };
  }
  if (!/<style>/i.test(html) && !html.includes("{{{styles}}}")) {
    return {
      html: html.replace("</head>", "<style>{{{styles}}}</style></head>"),
      css,
      notes: candidate.notes || "Injected dynamic style placeholder into AI template.",
      mappingSummary: candidate.mappingSummary,
    };
  }
  return {
    html,
    css,
    notes: candidate.notes || "AI template generated.",
    mappingSummary: candidate.mappingSummary,
  };
}

/**
 * Strips non-visual noise from uploaded HTML before sending to OpenAI:
 * - Removes <script>/<noscript> blocks (irrelevant for template conversion)
 * - Removes HTML comments
 * - Replaces large base64 data URIs with a short sentinel to avoid token bloat
 * - Collapses excessive blank lines
 * This reduces token count by 20–50% for typical templates without losing layout info.
 */
function cleanSourceHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/data:[^;]+;base64,[A-Za-z0-9+/=]{40,}/g, "data:image/placeholder;base64,...")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractJsonObject(input: string): string | null {
  const start = input.indexOf("{");
  const end = input.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  return input.slice(start, end + 1);
}

async function callOpenAiTemplateTransformForModel(
  sourceHtml: string,
  model: string
): Promise<AiTemplateResult | null> {
  if (!config.openAiApiKey) return null;

  const cleaned = cleanSourceHtml(sourceHtml);
  const prompt = `You are converting an uploaded HTML invoice design into a BillBook Handlebars template.
Return raw JSON only — no markdown, no code fences: { "html": "...", "css": "...", "notes": "...", "mappingSummary": "..." }

STEP 1 — ANALYSE THE SOURCE FIRST:
Before writing any output, mentally note:
  a) Does the source have a header with seller/business information? (logo, company name, address, GSTIN)
  b) Does the source have a footer? (payment terms, bank details, legal notice, signature block)
  c) Does the source have a shipping address section?
  d) Does the source have purchase-reference fields (original bill number / payment terms)?
  e) Does the source show bank or payment instructions (account, IFSC, UPI) for the buyer?
  f) What columns does the line-items table have?
  g) Does the source show a tax breakdown (CGST/SGST/IGST)?
  Only bind or include a section in the output if it was present in the source.

${INVOICE_TEMPLATE_PAYLOAD_REFERENCE}

RULES (follow all strictly):
1. PRESERVE the original visual design and structure exactly — same layout, same sections, same typography.
   Only replace static/hardcoded data values with the correct Handlebars placeholder.
2. NEVER use helper expressions. All money and date values are pre-formatted — use them as plain variables:
   WRONG: {{formatDate invoiceDate}}  {{currency totalAmount}}
   RIGHT: {{invoiceDate}}             {{totalAmount}}
3. Allowed constructs ONLY: {{variable.path}}, {{{tripleStash}}}, {{#if x}}…{{/if}},
   {{#each x}}…{{/each}}, {{#unless x}}…{{/unless}}, {{else}}, @index, @first, @last.
   CRITICAL: ANY expression with multiple tokens is FORBIDDEN — "{{word argument}}" form NEVER works.
   WRONG: {{inc @index}}  {{addOne @index}}  {{add @index 1}}
   RIGHT: {{serialNumber}} — already 1-based, no helper needed.
4. REQUIRED — items loop (use the columns the source actually has):
   {{#each items}}
     {{serialNumber}} | {{name}} | {{quantity}} | {{unitPrice}} | {{discountPercent}} | {{taxableAmount}} | {{taxAmount}} | {{lineTotal}}
     {{#if codeLine}}<small>{{codeLine}}</small>{{/if}}
   {{/each}}
5. REQUIRED placeholders: {{invoiceNumber}}, {{invoiceDate}}, {{fromCard.name}}, {{toCard.name}},
   {{totalAmount}}, {{balanceDue}}.
6. CSS: inject styles via <style>{{{styles}}}</style> inside <head>. Extract ALL inline styles
   and <style> block contents into the css output field; leave only {{{styles}}} in html.
7. Header/footer policy (based on STEP 1 analysis):
   - If source header has business/seller info → bind to {{business.name}}, {{business.gstinOrDash}},
     {{business.contactOrDash}}, {{business.addressOrDash}}.
   - Any website/URL in header or footer → {{business.website}} wrapped in {{#if business.website}}…{{/if}}.
     Never keep a hardcoded domain from the uploaded HTML; if empty, omit the URL line.
   - If source has NO header with business info → do NOT add one.
   - Keep all original footer text (legal/payment/disclaimer); only replace hardcoded values where a matching field exists.
   - DO NOT invent new sections that were absent in source.
8. Type-adaptive substitutions (only where the source already has these):
   - Document title label → {{documentTitle}}
   - Party section headings → {{fromCard.title}}, {{toCard.title}}
   - Shipping section (if present) → wrap with {{#if showShipping}} … {{/if}}
   - Purchase-reference fields (if present) → wrap with {{#if showPurchaseMeta}} … {{/if}}
   - Bank / payment remittance block (if present) → wrap with {{#if showPaymentBankDetails}} … {{/if}}
     use {{paymentBankTitle}} and {{#each paymentBankLines}}{{this}}{{/each}} — never hardcode account numbers from the upload
   - Round-off row (if present) → wrap with {{#if showRoundOff}} … {{/if}}
   - Tax rate display → {{taxSummary.cgst.rate}}{{taxSummary.cgst.rateSuffix}} (and sgst/igst similarly)
9. Replace all static placeholder text (e.g. "Company Name", "Invoice #001", "Customer Name") with the correct variable.
10. html must be a complete valid <html>…</html> document.
11. notes: one sentence summarising the conversion (layout type, sections present, CSS lines extracted).
12. mappingSummary: comma-separated list of REQUIRED fields confirmed present.

SOURCE_HTML:
${cleaned.slice(0, 28000)}
`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.openAiApiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            "You are a Handlebars template specialist for BillBook invoicing. Convert invoice HTML to backend-compatible Handlebars templates with exact visual fidelity to the source. Output raw JSON only — absolutely no markdown fences, no prose outside the JSON object.",
        },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) {
    return null;
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content ?? "";
  const rawJson = extractJsonObject(content);
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as Partial<AiTemplateResult>;
    return {
      html: parsed.html ?? "",
      css: parsed.css ?? "",
      notes: parsed.notes ?? "",
      mappingSummary: parsed.mappingSummary ?? "",
    };
  } catch {
    return null;
  }
}

async function callOpenAiTemplateRepair(
  initialResult: AiTemplateResult,
  issues: { warnings: string[]; errors: string[] },
  model: string
): Promise<AiTemplateResult | null> {
  if (!config.openAiApiKey) return null;
  const issueLines = [
    ...issues.errors.map((e) => `[ERROR] ${e}`),
    ...issues.warnings.map((w) => `[WARNING] ${w}`),
  ].join("\n");
  const prompt = `Fix ONLY the listed issues in this Handlebars invoice template. Do NOT restructure or redesign parts that are already working.
Return raw JSON only — no markdown, no code fences: { "html": "...", "css": "...", "notes": "...", "mappingSummary": "..." }

ISSUES TO FIX:
${issueLines}

CONSTRAINTS:
- Touch only what is needed to fix the listed issues; preserve all other markup and styles
- All money amounts and dates are pre-formatted strings — NEVER add {{formatDate …}} or {{currency …}} helpers
- Allowed constructs: {{variable.path}}, {{{tripleStash}}}, {{#if/each/unless}}…{{/if/each/unless}}, {{else}}, @index, @first, @last
- NEVER write "{{word argument}}" form — any multi-token expression is invalid. Use {{serialNumber}} for row numbers.
- html must be a complete <html>…</html> document with <style>{{{styles}}}</style> inside <head>
- items loop MUST use: {{#each items}}…{{serialNumber}} {{name}} {{lineTotal}}…{{/each}}
- Keep source header/footer structure intact; do not add new sections not present in source
- Footer/header URLs → {{#if business.website}}{{business.website}}{{/if}} — never hardcoded domains from the upload
- Use {{documentTitle}}, {{fromCard.title}}, {{toCard.title}} only where source has those labels; don't force new blocks
- If source already has shipping/purchase-meta blocks, keep/adapt them with {{#if showShipping}} / {{#if showPurchaseMeta}}
- If source has bank/payment instructions, gate with {{#if showPaymentBankDetails}} using {{paymentBankTitle}} and {{#each paymentBankLines}}

${INVOICE_TEMPLATE_PAYLOAD_REFERENCE}

CURRENT TEMPLATE HTML:
${initialResult.html.slice(0, 22000)}
${(initialResult.css || "").trim() ? `\nEXTRACTED CSS:\n${initialResult.css.slice(0, 8000)}` : ""}
`;

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.openAiApiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        {
          role: "system",
          content:
            "You repair Handlebars invoice templates by fixing specific validation issues without changing what already works. Output raw JSON only — no markdown fences, no prose outside the JSON object.",
        },
        { role: "user", content: prompt },
      ],
      response_format: { type: "json_object" },
    }),
  });

  if (!response.ok) return null;
  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content ?? "";
  const rawJson = extractJsonObject(content);
  if (!rawJson) return null;
  try {
    const parsed = JSON.parse(rawJson) as Partial<AiTemplateResult>;
    return {
      html: parsed.html ?? "",
      css: parsed.css ?? "",
      notes: parsed.notes ?? "",
      mappingSummary: parsed.mappingSummary ?? "",
    };
  } catch {
    return null;
  }
}

export async function transformInvoiceTemplateWithAi(
  input: AiTemplateTransformInput
): Promise<AiTemplateTransformOutput> {
  const src = input.sourceHtml.trim();
  const configuredModels = config.openAiTemplateModels.map((m) => m.trim()).filter(Boolean);
  const primaryModel = (config.openAiModel || configuredModels[0] || "gpt-5.4").trim();
  const fallbackModels = configuredModels.filter((m) => m !== primaryModel);
  const modelSequence = [primaryModel, ...fallbackModels];
  templateDebugLog("transform requested", {
    sourceLength: input.sourceHtml.length,
    trimmedLength: src.length,
    modelCandidates: modelSequence,
    primaryModel,
    hasOpenAiApiKey: Boolean(config.openAiApiKey),
  });
  if (!src) {
    const validation = validateTemplate(DEFAULT_INVOICE_HTML_TEMPLATE);
    templateDebugLog("empty source html, using default template", {
      qualityScore: validation.qualityScore,
      warnings: validation.warnings,
      errors: validation.errors,
    });
    return {
      html: DEFAULT_INVOICE_HTML_TEMPLATE,
      css: DEFAULT_INVOICE_CSS_TEMPLATE,
      aiNotes: "Empty HTML input. Applied platform default invoice template.",
      placeholderManifest: {
        requiredKeys: REQUIRED_TEMPLATE_KEYS,
        optionalKeys: OPTIONAL_TEMPLATE_KEYS,
        detectedTokens: validation.detectedTokens,
        validationWarnings: validation.warnings,
        validationErrors: validation.errors,
        disallowedExpressions: validation.disallowedExpressions,
        qualityScore: validation.qualityScore,
        selectedModel: "default-fallback",
        modelAttempts: [],
      },
    };
  }

  const modelAttempts: ModelAttempt[] = [];

  let selectedModel = "default-fallback";
  let normalized = normalizeAiResult(null);
  let validation = validateTemplate(normalized.html);
  let hasModelCandidate = false;
  let llmError: string | null = null;

  // Sequential fallback: call next model only when prior output is not usable enough.
  const sequentialStarted = Date.now();
  for (const model of modelSequence) {
    try {
      const started = Date.now();
      const result = await callOpenAiTemplateTransformForModel(src, model);
      if (!result) throw new Error("Model returned no usable output");
      const latencyMs = Date.now() - started;

      const candidate = normalizeAiResult(result);
      const candidateValidation = validateTemplate(candidate.html);
      modelAttempts.push({
        model,
        stage: "transform",
        status: "success",
        latencyMs,
        qualityScore: candidateValidation.qualityScore,
        errors: candidateValidation.errors,
      });
      templateDebugLog("model transform completed", {
        model,
        latencyMs,
        qualityScore: candidateValidation.qualityScore,
        errorCount: candidateValidation.errors.length,
        warningCount: candidateValidation.warnings.length,
      });

      if (!hasModelCandidate || candidateValidation.qualityScore >= validation.qualityScore) {
        hasModelCandidate = true;
        selectedModel = model;
        normalized = candidate;
        validation = candidateValidation;
      }

      // Stop once a high-quality error-free candidate is found.
      if (candidateValidation.errors.length === 0 && candidateValidation.qualityScore >= 95) {
        break;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown model error";
      modelAttempts.push({
        model,
        stage: "transform",
        status: "error",
        latencyMs: 0,
        errors: [message],
      });
      llmError = message;
      templateDebugLog("model transform failed", { model, error: message });
      continue;
    }
  }
  templateDebugLog("sequential transform wall time", {
    wallMs: Date.now() - sequentialStarted,
    models: modelSequence.length,
  });

  let repairNotes = "";

  // Only invoke the repair pass for hard errors or genuinely low quality scores.
  // Warnings alone (optional placeholders, etc.) do not justify another expensive LLM call.
  if (config.openAiApiKey && (validation.errors.length > 0 || validation.qualityScore < 60)) {
    const repairModel =
      config.openAiTemplateRepairModel ||
      modelSequence[modelSequence.length - 1] ||
      config.openAiModel;
    const started = Date.now();
    const repaired = await callOpenAiTemplateRepair(
      normalized,
      {
        warnings: validation.warnings,
        errors: validation.errors,
      },
      repairModel
    );
    const latencyMs = Date.now() - started;
    if (repaired) {
      const repairedNormalized = normalizeAiResult(repaired);
      const repairedValidation = validateTemplate(repairedNormalized.html);
      modelAttempts.push({
        model: repairModel,
        stage: "repair",
        status: "success",
        latencyMs,
        qualityScore: repairedValidation.qualityScore,
        errors: repairedValidation.errors,
      });
      templateDebugLog("repair pass completed", {
        repairModel,
        latencyMs,
        qualityScore: repairedValidation.qualityScore,
        errorCount: repairedValidation.errors.length,
        warningCount: repairedValidation.warnings.length,
      });
      if (repairedValidation.qualityScore >= validation.qualityScore) {
        selectedModel = `${selectedModel} -> ${repairModel}`;
        normalized = repairedNormalized;
        validation = repairedValidation;
        repairNotes = `Re-processed with ${repairModel} to resolve quality issues.`;
      }
    } else {
      modelAttempts.push({
        model: repairModel,
        stage: "repair",
        status: "error",
        latencyMs,
        errors: ["Repair model returned no usable output"],
      });
      templateDebugLog("repair pass returned no usable output", {
        repairModel,
        latencyMs,
      });
    }
  }

  const isDefaultFallback = selectedModel === "default-fallback";
  const aiNotesParts: string[] = [];

  if (normalized.notes?.trim()) {
    aiNotesParts.push(normalized.notes.trim());
  }
  if (normalized.mappingSummary?.trim()) {
    aiNotesParts.push(`Required fields confirmed: ${normalized.mappingSummary.trim()}.`);
  }
  if (repairNotes) {
    aiNotesParts.push(repairNotes);
  }
  if (isDefaultFallback) {
    aiNotesParts.push(
      "The uploaded HTML did not contain a recognizable invoice structure. The platform default template was applied to ensure compatibility."
    );
  } else if (llmError) {
    // Sanitize: never expose raw API error strings (may contain status codes, URLs, keys).
    aiNotesParts.push(
      "AI service was temporarily unavailable; the best available result was used."
    );
  }

  const aiNotes = aiNotesParts.join(" ");

  templateDebugLog("transform finalized", {
    selectedModel,
    qualityScore: validation.qualityScore,
    warnings: validation.warnings,
    errors: validation.errors,
    usedDefaultFallback: selectedModel === "default-fallback",
    modelAttempts: modelAttempts.map((attempt) => ({
      model: attempt.model,
      stage: attempt.stage,
      status: attempt.status,
      latencyMs: attempt.latencyMs,
      qualityScore: attempt.qualityScore,
      errors: attempt.errors,
    })),
  });

  return {
    html: normalized.html,
    css: normalized.css,
    aiNotes,
    placeholderManifest: {
      requiredKeys: REQUIRED_TEMPLATE_KEYS,
      optionalKeys: OPTIONAL_TEMPLATE_KEYS,
      detectedTokens: validation.detectedTokens,
      validationWarnings: validation.warnings,
      validationErrors: validation.errors,
      disallowedExpressions: validation.disallowedExpressions,
      qualityScore: validation.qualityScore,
      selectedModel,
      modelAttempts,
    },
  };
}

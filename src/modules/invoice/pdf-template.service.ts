import { and, eq, isNull } from "drizzle-orm";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import { invoiceTemplateAssignments, invoiceTemplateVersions } from "../../db/schema/index.js";
import {
  DEFAULT_INVOICE_CSS_TEMPLATE,
  DEFAULT_INVOICE_HTML_TEMPLATE,
} from "../../templates/pdf/invoice/index.js";
import type { InvoiceHtmlTemplateDefinition } from "../../utils/invoice-pdf-html.js";
import { readTextFile } from "../../utils/storage.js";

export interface ResolvedInvoicePdfTemplate {
  templateVersionId: number | null;
  templateId: string;
  version: string;
  template: InvoiceHtmlTemplateDefinition;
}

const BUILT_IN_TEMPLATE: ResolvedInvoicePdfTemplate = {
  templateVersionId: null,
  templateId: "platform-default",
  version: "1",
  template: { html: DEFAULT_INVOICE_HTML_TEMPLATE, css: DEFAULT_INVOICE_CSS_TEMPLATE },
};

async function materializeTemplate(version: {
  id: number;
  version: number;
  template_id: number;
  transformed_html_storage_path: string;
  transformed_css_storage_path: string | null;
  template?: { slug: string };
}): Promise<ResolvedInvoicePdfTemplate> {
  const [html, css] = await Promise.all([
    readTextFile(version.transformed_html_storage_path),
    version.transformed_css_storage_path
      ? readTextFile(version.transformed_css_storage_path)
      : null,
  ]).catch((error: unknown) => {
    console.error(`Invoice template version ${version.id} could not be loaded`, error);
    return [null, null];
  });

  // A lost design file must not stop a shop from printing bills.
  if (!html) return BUILT_IN_TEMPLATE;

  return {
    templateVersionId: version.id,
    templateId: version.template?.slug ?? String(version.template_id),
    version: String(version.version),
    template: {
      html,
      css: css ?? DEFAULT_INVOICE_CSS_TEMPLATE,
    },
  };
}

async function getAssignment(businessId: number) {
  const businessSpecific = await db.query.invoiceTemplateAssignments.findFirst({
    where: eq(invoiceTemplateAssignments.business_id, businessId),
    with: { templateVersion: { with: { template: true } } },
  });
  if (businessSpecific) return businessSpecific;
  const platformDefault = await db.query.invoiceTemplateAssignments.findFirst({
    where: and(
      eq(invoiceTemplateAssignments.is_platform_default, true),
      isNull(invoiceTemplateAssignments.business_id)
    ),
    with: { templateVersion: { with: { template: true } } },
  });
  return platformDefault ?? null;
}

export async function resolveInvoicePdfTemplate(
  businessId: number
): Promise<ResolvedInvoicePdfTemplate> {
  const assignment = await getAssignment(businessId);
  if (!assignment) return BUILT_IN_TEMPLATE;

  const version = assignment.templateVersion;
  if (!version) {
    throw new ApiError(500, "Template assignment is invalid", { code: ErrorCode.BAD_REQUEST });
  }

  return materializeTemplate(version);
}

export async function resolveInvoicePdfTemplateForVersion(
  templateVersionId: number
): Promise<ResolvedInvoicePdfTemplate> {
  const version = await db.query.invoiceTemplateVersions.findFirst({
    where: eq(invoiceTemplateVersions.id, templateVersionId),
    with: { template: true },
  });
  if (!version) {
    throw new ApiError(404, "Template version not found", { code: ErrorCode.NOT_FOUND });
  }
  return materializeTemplate(version);
}

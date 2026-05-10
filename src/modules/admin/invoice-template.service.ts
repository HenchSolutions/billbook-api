import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { config } from "../../config.js";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { db } from "../../db/client.js";
import {
  businesses,
  invoiceTemplateAssignments,
  invoiceTemplates,
  invoiceTemplateVersions,
} from "../../db/schema/index.js";
import type { InvoicePdfData } from "../../types/invoice-pdf.types.js";
import { renderInvoiceHtml } from "../../utils/invoice-pdf-html.js";
import { getSignedUrl, uploadFile } from "../../utils/storage.js";
import { readTextFile } from "../../utils/storage.js";
import { transformInvoiceTemplateWithAi } from "./invoice-template-ai.service.js";

function templateDebugLog(message: string, data?: Record<string, unknown>) {
  if (!config.invoiceTemplateDebugLogs) return;
  if (data) {
    console.info(`[invoice-template-admin] ${message}`, data);
    return;
  }
  console.info(`[invoice-template-admin] ${message}`);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 100);
}

function getSampleInvoiceData(): InvoicePdfData {
  return {
    invoiceNumber: "INV-2026-0001",
    invoiceDate: new Date("2026-04-01"),
    dueDate: new Date("2026-04-08"),
    invoiceType: "SALE_INVOICE",
    business: {
      name: "Acme Global Traders",
      website: "https://acme.example",
      gstin: "27ABCDE1234F1Z5",
      email: "accounts@acme.example",
      phone: "+91-9876543210",
      street: "14 Industrial Avenue",
      area: "Sector 7",
      city: "Pune",
      state: "Maharashtra",
      pincode: "411001",
      country: "India",
    },
    party: {
      name: "Zenith Retail Pvt Ltd",
      gstin: "29AAAAA0000A1Z5",
      email: "payables@zenith.example",
      phone: "+91-9123456789",
      address: "88 Market Road",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560001",
    },
    shippingParty: {
      name: "Zenith Retail Warehouse",
      gstin: "29AAAAA0000A1Z5",
      email: "warehouse@zenith.example",
      phone: "+91-9988776655",
      address: "12 Logistics Park",
      city: "Bengaluru",
      state: "Karnataka",
      postalCode: "560099",
    },
    items: [
      {
        name: "Premium Office Chair",
        hsnCode: "940130",
        quantity: "2.00",
        unitPrice: "7500.00",
        discountPercent: "5.00",
        discountAmount: "750.00",
        taxableAmount: "14250.00",
        taxAmount: "2565.00",
        lineTotal: "16815.00",
      },
      {
        name: "Ergonomic Desk Lamp",
        hsnCode: "940520",
        quantity: "3.00",
        unitPrice: "1800.00",
        discountPercent: "0.00",
        discountAmount: "0.00",
        taxableAmount: "5400.00",
        taxAmount: "972.00",
        lineTotal: "6372.00",
      },
    ],
    lineItemsTaxableSum: "19650.00",
    invoiceDiscountPercentAmount: "0.00",
    hasInvoiceLevelDiscount: false,
    subTotal: "19650.00",
    discountAmount: "0.00",
    discountPercent: "0.00",
    totalTax: "3537.00",
    taxSummary: {
      cgst: { rate: "9%", amount: "1768.50" },
      sgst: { rate: "9%", amount: "1768.50" },
      igst: { rate: "0%", amount: "0.00" },
    },
    totalAmount: "22437.00",
    paidAmount: "10000.00",
    balanceDue: "12437.00",
    roundOffAmount: "0.00",
    notes: "Sample preview invoice for template validation.",
    isPaid: false,
    paymentBankDetails: {
      label: "Primary — HDFC Current",
      accountHolderName: "Acme Global Traders",
      bankAccountNumber: "50100456789012",
      bankName: "HDFC Bank Ltd.",
      branchName: "Pune Camp",
      ifscCode: "HDFC0001234",
      bankCity: "Pune",
      bankState: "Maharashtra",
    },
  };
}

async function assertBusinessExists(businessId: number): Promise<void> {
  const row = await db.query.businesses.findFirst({
    where: eq(businesses.id, businessId),
    columns: { id: true },
  });
  if (!row) {
    throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
  }
}

export class InvoiceTemplateAdminService {
  private assertPublishableManifest(
    manifest: Record<string, unknown> | null | undefined,
    templateId: number,
    versionId: number
  ) {
    const m = manifest ?? {};
    const score = Number(m.qualityScore ?? 0);
    const errors = Array.isArray(m.validationErrors) ? m.validationErrors : [];
    const minPublish = Math.max(0, Math.min(100, config.invoiceTemplateMinQualityPublish || 80));
    if (errors.length > 0 || score < minPublish) {
      throw new ApiError(400, "Template version does not satisfy publish gate", {
        code: ErrorCode.BAD_REQUEST,
        templateId,
        versionId,
        qualityScore: score,
        minPublishScore: minPublish,
        validationErrors: errors,
      });
    }
  }

  private async createVersionFromSource(input: {
    templateId: number;
    sourceHtml: string;
    uploadedBy: number;
  }) {
    templateDebugLog("create version requested", {
      templateId: input.templateId,
      sourceLength: input.sourceHtml.length,
      uploadedBy: input.uploadedBy,
    });
    const [latestVersion] = await db
      .select({
        version: sql<number>`COALESCE(MAX(${invoiceTemplateVersions.version}), 0)`,
      })
      .from(invoiceTemplateVersions)
      .where(eq(invoiceTemplateVersions.template_id, input.templateId));
    const nextVersion = (latestVersion?.version ?? 0) + 1;

    const transformed = await transformInvoiceTemplateWithAi({ sourceHtml: input.sourceHtml });
    const minDraft = Math.max(0, Math.min(100, config.invoiceTemplateMinQualityDraft || 55));
    const hasCriticalWarnings = transformed.placeholderManifest.validationWarnings.some((w) =>
      w.toLowerCase().includes("missing required placeholder")
    );
    if (
      (hasCriticalWarnings && transformed.placeholderManifest.qualityScore < minDraft) ||
      transformed.placeholderManifest.validationErrors.length > 0
    ) {
      templateDebugLog("create version rejected by quality gate", {
        templateId: input.templateId,
        qualityScore: transformed.placeholderManifest.qualityScore,
        minDraftScore: minDraft,
        warnings: transformed.placeholderManifest.validationWarnings,
        errors: transformed.placeholderManifest.validationErrors,
      });
      throw new ApiError(
        400,
        "AI could not produce a reliable template from uploaded HTML. Please upload a cleaner HTML or include expected invoice placeholders.",
        {
          code: ErrorCode.BAD_REQUEST,
          qualityScore: transformed.placeholderManifest.qualityScore,
          minDraftScore: minDraft,
          warnings: transformed.placeholderManifest.validationWarnings,
          errors: transformed.placeholderManifest.validationErrors,
          disallowedExpressions: transformed.placeholderManifest.disallowedExpressions,
        }
      );
    }
    const basePath = `invoice-templates/${input.templateId}/v${nextVersion}`;
    const rawPath = `${basePath}/raw.html`;
    const htmlPath = `${basePath}/transformed.html`;
    const cssPath = `${basePath}/transformed.css`;
    const renderedPreviewPath = `${basePath}/rendered-preview.html`;
    const renderedPreviewHtml = renderInvoiceHtml(getSampleInvoiceData(), {
      html: transformed.html,
      css: transformed.css,
    });

    const [storedRaw, storedHtml, storedCss, storedRenderedPreview] = await Promise.all([
      uploadFile(rawPath, Buffer.from(input.sourceHtml, "utf-8"), "text/html"),
      uploadFile(htmlPath, Buffer.from(transformed.html, "utf-8"), "text/html"),
      uploadFile(cssPath, Buffer.from(transformed.css, "utf-8"), "text/css"),
      uploadFile(renderedPreviewPath, Buffer.from(renderedPreviewHtml, "utf-8"), "text/html"),
    ]);

    const version = (
      await db
        .insert(invoiceTemplateVersions)
        .values({
          template_id: input.templateId,
          version: nextVersion,
          status: "DRAFT",
          raw_html_storage_path: storedRaw ?? rawPath,
          transformed_html_storage_path: storedHtml ?? htmlPath,
          transformed_css_storage_path: storedCss ?? cssPath,
          placeholder_manifest: transformed.placeholderManifest,
          ai_notes: transformed.aiNotes,
          // Legacy column name, now used to store rendered HTML preview path.
          preview_pdf_storage_path: storedRenderedPreview ?? renderedPreviewPath,
          created_by: input.uploadedBy,
        })
        .returning()
    )[0];

    const previewPath = version.preview_pdf_storage_path ?? version.transformed_html_storage_path;
    const previewUrl = await getSignedUrl(previewPath);
    templateDebugLog("create version completed", {
      templateId: input.templateId,
      versionId: version.id,
      version: version.version,
      qualityScore: transformed.placeholderManifest.qualityScore,
      selectedModel: transformed.placeholderManifest.selectedModel,
      warnings: transformed.placeholderManifest.validationWarnings,
      errors: transformed.placeholderManifest.validationErrors,
      previewPath,
    });
    return {
      templateId: input.templateId,
      versionId: version.id,
      version: version.version,
      status: version.status,
      aiNotes: version.ai_notes,
      placeholderManifest: version.placeholder_manifest,
      previewUrl,
    };
  }

  async listTemplates() {
    const rows = await db.query.invoiceTemplates.findMany({
      where: eq(invoiceTemplates.is_archived, false),
      with: {
        versions: {
          orderBy: [desc(invoiceTemplateVersions.version)],
        },
      },
      orderBy: [desc(invoiceTemplates.updated_at)],
    });
    return Promise.all(
      rows.map(async (template) => {
        const versions = await Promise.all(
          (template.versions ?? []).map(async (version) => {
            const previewPath =
              version.preview_pdf_storage_path ?? version.transformed_html_storage_path;
            const previewUrl = previewPath ? await getSignedUrl(previewPath) : null;
            const manifest = (version.placeholder_manifest ?? {}) as {
              qualityScore?: number;
              selectedModel?: string;
              validationWarnings?: string[];
              validationErrors?: string[];
            };
            return {
              id: version.id,
              version: version.version,
              status: version.status,
              qualityScore: Number(manifest.qualityScore ?? 0),
              selectedModel: manifest.selectedModel ?? "unknown",
              validationWarnings: manifest.validationWarnings ?? [],
              validationErrors: manifest.validationErrors ?? [],
              aiNotes: version.ai_notes ?? "",
              previewUrl,
              createdAt: version.created_at,
            };
          })
        );
        return {
          id: template.id,
          name: template.name,
          slug: template.slug,
          scope: template.scope,
          ownerBusinessId: template.owner_business_id,
          createdBy: template.created_by,
          createdAt: template.created_at,
          updatedAt: template.updated_at,
          versions,
        };
      })
    );
  }

  async uploadTemplate(input: {
    templateId?: number;
    name: string;
    scope: "PLATFORM" | "ORG";
    ownerBusinessId?: number;
    sourceHtml: string;
    uploadedBy: number;
  }) {
    templateDebugLog("upload template requested", {
      templateId: input.templateId ?? null,
      name: input.name,
      scope: input.scope,
      ownerBusinessId: input.ownerBusinessId ?? null,
      sourceLength: input.sourceHtml.length,
      uploadedBy: input.uploadedBy,
    });
    if (input.scope === "ORG" && !input.ownerBusinessId) {
      throw new ApiError(400, "ownerBusinessId is required for ORG scope", {
        code: ErrorCode.BAD_REQUEST,
      });
    }
    if (input.ownerBusinessId) {
      await assertBusinessExists(input.ownerBusinessId);
    }

    const now = Date.now();
    const baseSlug = slugify(input.name || "invoice-template");
    const resolvedSlug = `${baseSlug}-${now}`;

    const template =
      input.templateId != null
        ? await db.query.invoiceTemplates.findFirst({
            where: eq(invoiceTemplates.id, input.templateId),
          })
        : null;

    const templateId =
      template?.id ??
      (
        await db
          .insert(invoiceTemplates)
          .values({
            name: input.name,
            slug: resolvedSlug,
            scope: input.scope,
            owner_business_id: input.ownerBusinessId ?? null,
            created_by: input.uploadedBy,
          })
          .returning({ id: invoiceTemplates.id })
      )[0].id;

    if (template && template.scope === "ORG" && template.owner_business_id == null) {
      throw new ApiError(400, "ORG template must have owner business", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const created = await this.createVersionFromSource({
      templateId,
      sourceHtml: input.sourceHtml,
      uploadedBy: input.uploadedBy,
    });
    templateDebugLog("upload template completed", {
      templateId: created.templateId,
      versionId: created.versionId,
      version: created.version,
      status: created.status,
    });
    return created;
  }

  async publishTemplate(templateId: number, versionId?: number) {
    const target =
      versionId != null
        ? await db.query.invoiceTemplateVersions.findFirst({
            where: and(
              eq(invoiceTemplateVersions.id, versionId),
              eq(invoiceTemplateVersions.template_id, templateId)
            ),
          })
        : await db.query.invoiceTemplateVersions.findFirst({
            where: and(
              eq(invoiceTemplateVersions.template_id, templateId),
              eq(invoiceTemplateVersions.status, "DRAFT")
            ),
            orderBy: [desc(invoiceTemplateVersions.version)],
          });

    if (!target) {
      throw new ApiError(404, "Template version not found", { code: ErrorCode.NOT_FOUND });
    }
    this.assertPublishableManifest(
      (target.placeholder_manifest as Record<string, unknown> | null | undefined) ?? null,
      templateId,
      target.id
    );

    await db
      .update(invoiceTemplateVersions)
      .set({ status: "PUBLISHED" })
      .where(eq(invoiceTemplateVersions.id, target.id));

    return { templateId, versionId: target.id, version: target.version, status: "PUBLISHED" };
  }

  async assignTemplate(input: {
    templateVersionId: number;
    businessId?: number;
    setAsPlatformDefault: boolean;
    assignedBy: number;
  }) {
    const version = await db.query.invoiceTemplateVersions.findFirst({
      where: eq(invoiceTemplateVersions.id, input.templateVersionId),
      with: { template: true },
    });
    if (!version || version.status !== "PUBLISHED") {
      throw new ApiError(400, "Only published template versions can be assigned", {
        code: ErrorCode.BAD_REQUEST,
      });
    }
    if (version.template?.is_archived) {
      throw new ApiError(400, "Cannot assign a version from an archived template", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    if (input.businessId != null) {
      await assertBusinessExists(input.businessId);
    }

    await db.transaction(async (tx) => {
      if (input.setAsPlatformDefault || input.businessId == null) {
        await tx
          .delete(invoiceTemplateAssignments)
          .where(eq(invoiceTemplateAssignments.is_platform_default, true));
        await tx.insert(invoiceTemplateAssignments).values({
          business_id: null,
          template_version_id: input.templateVersionId,
          is_platform_default: true,
          created_by: input.assignedBy,
        });
        return;
      }

      const businessId = input.businessId;
      const existing = await tx.query.invoiceTemplateAssignments.findFirst({
        where: eq(invoiceTemplateAssignments.business_id, businessId),
      });
      if (existing) {
        await tx
          .update(invoiceTemplateAssignments)
          .set({
            template_version_id: input.templateVersionId,
            is_platform_default: false,
            updated_at: new Date(),
          })
          .where(eq(invoiceTemplateAssignments.id, existing.id));
      } else {
        await tx.insert(invoiceTemplateAssignments).values({
          business_id: businessId,
          template_version_id: input.templateVersionId,
          is_platform_default: false,
          created_by: input.assignedBy,
        });
      }
    });

    return {
      templateVersionId: input.templateVersionId,
      businessId: input.businessId ?? null,
      scope: input.businessId != null ? "BUSINESS" : "PLATFORM",
    };
  }

  async getPreviewUrl(templateId: number, versionId: number) {
    const version = await db.query.invoiceTemplateVersions.findFirst({
      where: and(
        eq(invoiceTemplateVersions.id, versionId),
        eq(invoiceTemplateVersions.template_id, templateId)
      ),
    });
    if (!version) {
      throw new ApiError(404, "Template version not found", { code: ErrorCode.NOT_FOUND });
    }
    const previewPath = version.preview_pdf_storage_path ?? version.transformed_html_storage_path;
    if (!previewPath) {
      throw new ApiError(404, "Preview is not available", { code: ErrorCode.NOT_FOUND });
    }
    const url = await getSignedUrl(previewPath);
    return {
      templateId,
      versionId,
      previewUrl: url,
    };
  }

  async deleteTemplate(templateId: number) {
    const template = await db.query.invoiceTemplates.findFirst({
      where: eq(invoiceTemplates.id, templateId),
      columns: { id: true, is_archived: true },
    });
    if (!template) {
      throw new ApiError(404, "Template not found", { code: ErrorCode.NOT_FOUND });
    }
    if (template.is_archived) {
      return { templateId, deleted: true, alreadyDeleted: true };
    }

    const [assignmentUsage] = await db
      .select({ count: sql<number>`COUNT(*)::int` })
      .from(invoiceTemplateAssignments)
      .innerJoin(
        invoiceTemplateVersions,
        eq(invoiceTemplateAssignments.template_version_id, invoiceTemplateVersions.id)
      )
      .where(eq(invoiceTemplateVersions.template_id, templateId));

    if ((assignmentUsage?.count ?? 0) > 0) {
      throw new ApiError(
        409,
        "Template is assigned to business/platform. Unassign it before deletion.",
        {
          code: ErrorCode.CONFLICT,
          templateId,
        }
      );
    }

    await db
      .update(invoiceTemplates)
      .set({ is_archived: true, updated_at: new Date() })
      .where(eq(invoiceTemplates.id, templateId));

    return { templateId, deleted: true };
  }

  async getCompareUrls(templateId: number, versionId: number) {
    const version = await db.query.invoiceTemplateVersions.findFirst({
      where: and(
        eq(invoiceTemplateVersions.id, versionId),
        eq(invoiceTemplateVersions.template_id, templateId)
      ),
    });
    if (!version) {
      throw new ApiError(404, "Template version not found", { code: ErrorCode.NOT_FOUND });
    }
    const previewPath = version.preview_pdf_storage_path ?? version.transformed_html_storage_path;
    const [originalUrl, transformedUrl, renderedPreviewUrl] = await Promise.all([
      version.raw_html_storage_path ? getSignedUrl(version.raw_html_storage_path) : null,
      version.transformed_html_storage_path
        ? getSignedUrl(version.transformed_html_storage_path)
        : null,
      previewPath ? getSignedUrl(previewPath) : null,
    ]);
    return {
      templateId,
      versionId,
      originalTemplateUrl: originalUrl,
      transformedTemplateUrl: transformedUrl,
      renderedPreviewUrl,
    };
  }

  async unassignTemplate(templateId: number) {
    const template = await db.query.invoiceTemplates.findFirst({
      where: eq(invoiceTemplates.id, templateId),
      columns: { id: true },
    });
    if (!template) {
      throw new ApiError(404, "Template not found", { code: ErrorCode.NOT_FOUND });
    }
    const versions = await db
      .select({ id: invoiceTemplateVersions.id })
      .from(invoiceTemplateVersions)
      .where(eq(invoiceTemplateVersions.template_id, templateId));
    if (versions.length === 0) return { templateId, unassignedCount: 0 };
    const versionIds = versions.map((v) => v.id);
    await db
      .delete(invoiceTemplateAssignments)
      .where(inArray(invoiceTemplateAssignments.template_version_id, versionIds));
    return { templateId, unassignedCount: versionIds.length };
  }

  async reoptimizeTemplate(templateId: number, uploadedBy: number, versionId?: number) {
    const baseVersion =
      versionId != null
        ? await db.query.invoiceTemplateVersions.findFirst({
            where: and(
              eq(invoiceTemplateVersions.id, versionId),
              eq(invoiceTemplateVersions.template_id, templateId)
            ),
          })
        : await db.query.invoiceTemplateVersions.findFirst({
            where: eq(invoiceTemplateVersions.template_id, templateId),
            orderBy: [desc(invoiceTemplateVersions.version)],
          });

    if (!baseVersion) {
      throw new ApiError(404, "Template version not found", { code: ErrorCode.NOT_FOUND });
    }

    const sourcePath =
      baseVersion.raw_html_storage_path ?? baseVersion.transformed_html_storage_path;
    const sourceHtml = await readTextFile(sourcePath);
    if (!sourceHtml || sourceHtml.trim() === "") {
      throw new ApiError(400, "Base template HTML could not be loaded for re-optimization", {
        code: ErrorCode.BAD_REQUEST,
      });
    }

    const created = await this.createVersionFromSource({
      templateId,
      sourceHtml,
      uploadedBy,
    });
    return {
      ...created,
      reoptimizedFromVersionId: baseVersion.id,
      reoptimizedFromVersion: baseVersion.version,
    };
  }
}

export const invoiceTemplateAdminService = new InvoiceTemplateAdminService();

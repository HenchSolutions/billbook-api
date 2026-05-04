import { Request, Response } from "express";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { getUserId } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import {
  AssignInvoiceTemplateSchema,
  ExtendBusinessValiditySchema,
  ListAdminBusinessesQuerySchema,
  ListAdminTransactionsQuerySchema,
  PublishInvoiceTemplateSchema,
  ReoptimizeInvoiceTemplateSchema,
  UploadInvoiceTemplateSchema,
} from "../../utils/validation/index.js";
import { invoiceTemplateAdminService } from "./invoice-template.service.js";
import { adminService } from "./service.js";

export class AdminController {
  async listBusinesses(req: Request, res: Response) {
    const q = ListAdminBusinessesQuerySchema.parse(req.query);
    const result = await adminService.listRegisteredBusinesses(q.limit, q.offset);
    return ResponseHelper.success(res, result, "OK");
  }

  async listPlatformTransactions(req: Request, res: Response) {
    const q = ListAdminTransactionsQuerySchema.parse(req.query);
    const result = await adminService.listPlatformTransactions(
      q.startDate,
      q.endDate,
      q.limit,
      q.offset,
      q.businessId
    );
    return ResponseHelper.success(res, result, "OK");
  }

  async extendValidity(req: Request, res: Response) {
    const businessId = Number.parseInt(req.params.businessId ?? "", 10);
    if (!Number.isFinite(businessId) || businessId < 1) {
      throw new ApiError(400, "Invalid business id", { code: ErrorCode.BAD_REQUEST });
    }
    const body = ExtendBusinessValiditySchema.parse(req.body);
    const result = await adminService.extendBusinessValidity(
      businessId,
      body.additionalDays,
      body.remarks
    );
    return ResponseHelper.success(res, result, "Validity updated");
  }

  async listInvoiceTemplates(_req: Request, res: Response) {
    const result = await invoiceTemplateAdminService.listTemplates();
    return ResponseHelper.success(res, result, "Invoice templates retrieved");
  }

  async uploadInvoiceTemplate(req: Request, res: Response) {
    const validated = UploadInvoiceTemplateSchema.parse(req.body);
    const file = req.file;
    if (!file || !file.buffer || file.size === 0) {
      throw new ApiError(400, "templateFile is required", { code: ErrorCode.BAD_REQUEST });
    }

    const sourceHtml = file.buffer.toString("utf-8");
    const result = await invoiceTemplateAdminService.uploadTemplate({
      templateId: validated.templateId,
      name: validated.name,
      scope: validated.scope,
      ownerBusinessId: validated.ownerBusinessId,
      sourceHtml,
      uploadedBy: getUserId(req),
    });
    return ResponseHelper.created(res, result, "Invoice template uploaded");
  }

  async publishInvoiceTemplate(req: Request, res: Response) {
    const templateId = Number.parseInt(req.params.templateId ?? "", 10);
    if (!Number.isFinite(templateId) || templateId < 1) {
      throw new ApiError(400, "Invalid template id", { code: ErrorCode.BAD_REQUEST });
    }
    const body = PublishInvoiceTemplateSchema.parse(req.body ?? {});
    const result = await invoiceTemplateAdminService.publishTemplate(templateId, body.versionId);
    return ResponseHelper.success(res, result, "Invoice template published");
  }

  async reoptimizeInvoiceTemplate(req: Request, res: Response) {
    const templateId = Number.parseInt(req.params.templateId ?? "", 10);
    if (!Number.isFinite(templateId) || templateId < 1) {
      throw new ApiError(400, "Invalid template id", { code: ErrorCode.BAD_REQUEST });
    }
    const body = ReoptimizeInvoiceTemplateSchema.parse(req.body ?? {});
    const result = await invoiceTemplateAdminService.reoptimizeTemplate(
      templateId,
      getUserId(req),
      body.versionId
    );
    return ResponseHelper.success(res, result, "Invoice template re-optimized");
  }

  async assignInvoiceTemplate(req: Request, res: Response) {
    const body = AssignInvoiceTemplateSchema.parse(req.body);
    const result = await invoiceTemplateAdminService.assignTemplate({
      templateVersionId: body.templateVersionId,
      businessId: body.businessId,
      setAsPlatformDefault: body.setAsPlatformDefault,
      assignedBy: getUserId(req),
    });
    return ResponseHelper.success(res, result, "Invoice template assigned");
  }

  async getInvoiceTemplatePreview(req: Request, res: Response) {
    const templateId = Number.parseInt(req.params.templateId ?? "", 10);
    const versionId = Number.parseInt(req.params.versionId ?? "", 10);
    if (
      !Number.isFinite(templateId) ||
      templateId < 1 ||
      !Number.isFinite(versionId) ||
      versionId < 1
    ) {
      throw new ApiError(400, "Invalid template/version id", { code: ErrorCode.BAD_REQUEST });
    }
    const result = await invoiceTemplateAdminService.getPreviewUrl(templateId, versionId);
    return ResponseHelper.success(res, result, "Invoice template preview URL retrieved");
  }

  async deleteInvoiceTemplate(req: Request, res: Response) {
    const templateId = Number.parseInt(req.params.templateId ?? "", 10);
    if (!Number.isFinite(templateId) || templateId < 1) {
      throw new ApiError(400, "Invalid template id", { code: ErrorCode.BAD_REQUEST });
    }
    const result = await invoiceTemplateAdminService.deleteTemplate(templateId);
    return ResponseHelper.success(res, result, "Invoice template deleted");
  }

  async getInvoiceTemplateCompare(req: Request, res: Response) {
    const templateId = Number.parseInt(req.params.templateId ?? "", 10);
    const versionId = Number.parseInt(req.params.versionId ?? "", 10);
    if (
      !Number.isFinite(templateId) ||
      templateId < 1 ||
      !Number.isFinite(versionId) ||
      versionId < 1
    ) {
      throw new ApiError(400, "Invalid template/version id", { code: ErrorCode.BAD_REQUEST });
    }
    const result = await invoiceTemplateAdminService.getCompareUrls(templateId, versionId);
    return ResponseHelper.success(res, result, "Invoice template compare URLs retrieved");
  }

  async unassignInvoiceTemplate(req: Request, res: Response) {
    const templateId = Number.parseInt(req.params.templateId ?? "", 10);
    if (!Number.isFinite(templateId) || templateId < 1) {
      throw new ApiError(400, "Invalid template id", { code: ErrorCode.BAD_REQUEST });
    }
    const result = await invoiceTemplateAdminService.unassignTemplate(templateId);
    return ResponseHelper.success(res, result, "Invoice template assignments removed");
  }
}

export const adminController = new AdminController();

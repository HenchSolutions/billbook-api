import { Request, Response } from "express";
import type { InvoiceType } from "../../constants/enums.js";
import { ApiError, ErrorCode, INVOICE_TYPE_PURCHASE_INVOICE } from "../../constants/index.js";
import { toInvoiceResponseDto, toInvoiceDetailResponseDto } from "../../dtos/index.js";
import {
  assertStaffInvoiceDocumentAccess,
  staffAllowedInvoiceTypesOrNull,
} from "../../utils/invoice-page-access.js";
import { toMoneyString } from "../../utils/money.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { retryOnNumberClash } from "../../utils/retry-number-clash.js";
import { parsePathId } from "../../utils/route-params.js";
import {
  CancelInvoiceSchema,
  CreateInvoiceSchema,
  ListInvoicesQuerySchema,
  MarkInvoicePartyNotificationSchema,
  NextInvoiceNumberQuerySchema,
  RecordPaymentSchema,
  UpdateInvoiceSchema,
} from "../../utils/validation/index.js";
import { creditNoteService } from "../creditnotes/service.js";
import { outboundPaymentService } from "../payment/service.js";
import { receiptService } from "../receipt/service.js";
import { invoiceCommunicationsService } from "./communications.service.js";
import { invoiceService } from "./service.js";

export class InvoiceController {
  async createInvoice(req: Request, res: Response) {
    const validated = CreateInvoiceSchema.parse(req.body);
    assertStaffInvoiceDocumentAccess(req, validated.invoiceType as InvoiceType);

    const invoice = await retryOnNumberClash(() =>
      invoiceService.createInvoice(
        getBusinessId(req),
        validated.partyId,
        validated.consigneeId ?? null,
        validated.invoiceType,
        validated.invoiceDate,
        validated.dueDate,
        validated.items,
        validated.discountAmount,
        validated.discountPercent,
        validated.roundOffAmount,
        validated.notes,
        validated.sellingPriceMarginPercent,
        validated.sourceInvoiceId,
        validated.originalBillNumber,
        validated.originalBillDate,
        validated.paymentTermsDays,
        validated.businessBankAccountId,
        getUserId(req),
        getUser(req).role
      )
    );

    return ResponseHelper.created(
      res,
      toInvoiceResponseDto(invoice),
      "Invoice created successfully"
    );
  }

  async getNextInvoiceNumber(req: Request, res: Response) {
    const validated = NextInvoiceNumberQuerySchema.parse(req.query);
    assertStaffInvoiceDocumentAccess(
      req,
      validated.invoiceType != null ? (validated.invoiceType as InvoiceType) : undefined
    );
    const result = await invoiceService.previewNextInvoiceNumber(getBusinessId(req), {
      financialYear: validated.financialYear,
      invoiceDate: validated.invoiceDate,
      invoiceType: validated.invoiceType,
    });
    return ResponseHelper.success(
      res,
      {
        nextNumber: result.nextNumber,
        financialYear: result.financialYear,
        invoiceType: result.invoiceType,
      },
      "Next invoice number"
    );
  }

  async getInvoice(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const invoice = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, invoice.invoice_type as InvoiceType);
    const receiptRows = await receiptService.listAllocationsForInvoice(id, businessId);
    const creditNoteAllocRows = await creditNoteService.listAllocationsForInvoice(id, businessId);
    const returnEligibility = await invoiceService.computeReturnEligibilityBySourceLine(invoice);
    return ResponseHelper.success(
      res,
      toInvoiceDetailResponseDto(invoice, receiptRows, returnEligibility, creditNoteAllocRows),
      "Invoice retrieved successfully"
    );
  }

  async listInvoices(req: Request, res: Response) {
    const validated = ListInvoicesQuerySchema.parse(req.query);
    assertStaffInvoiceDocumentAccess(
      req,
      validated.invoiceType != null ? (validated.invoiceType as InvoiceType) : undefined
    );

    const laneFilter = staffAllowedInvoiceTypesOrNull(req);
    const invoiceTypesIn =
      validated.invoiceType == null && laneFilter !== "all" && laneFilter != null
        ? [...laneFilter]
        : undefined;

    const result = await invoiceService.listInvoices(getBusinessId(req), {
      status: validated.status,
      invoiceType: validated.invoiceType,
      invoiceTypesIn,
      partyId: validated.partyId,
      search: validated.search,
      startDate: validated.startDate,
      endDate: validated.endDate,
      limit: validated.pageSize,
      offset: (validated.page - 1) * validated.pageSize,
    });

    return ResponseHelper.success(
      res,
      {
        invoices: result.invoices.map(toInvoiceResponseDto),
        page: validated.page,
        pageSize: validated.pageSize,
        count: result.total,
        totals: {
          billed: result.billed,
          collected: result.collected,
          outstanding: result.outstanding,
          overdueCount: result.overdueCount,
        },
      },
      "Invoices retrieved successfully"
    );
  }

  async updateInvoice(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const validated = UpdateInvoiceSchema.parse(req.body);
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const existing = await invoiceService.getInvoice(id, businessId);
    const effectiveType = (validated.invoiceType ?? existing.invoice_type) as InvoiceType;
    assertStaffInvoiceDocumentAccess(req, effectiveType);
    const updated = await invoiceService.updateInvoice(
      id,
      businessId,
      validated,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toInvoiceResponseDto(updated),
      "Invoice updated successfully"
    );
  }

  async finalizeInvoice(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const inv = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, inv.invoice_type as InvoiceType);
    const finalized = await invoiceService.finalizeInvoice(
      id,
      businessId,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toInvoiceResponseDto(finalized),
      "Invoice finalized successfully"
    );
  }

  async recordPayment(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const validated = RecordPaymentSchema.parse(req.body);

    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const inv = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, inv.invoice_type as InvoiceType);
    const result = await retryOnNumberClash(() =>
      receiptService.recordPaymentForInvoice(
        businessId,
        id,
        inv.party_id,
        validated.amount,
        validated.paymentMethod,
        getUserId(req),
        validated.referenceNumber,
        validated.notes,
        getUser(req).role,
        validated.paidAt ? new Date(validated.paidAt) : undefined
      )
    );

    return ResponseHelper.created(
      res,
      {
        receipt: result.receipt,
        allocatedToThisInvoice: result.allocatedToThisInvoice,
        invoicePaidAmountAfter: result.invoicePaidAmountAfter,
        partyId: inv.party_id,
      },
      "Payment recorded successfully"
    );
  }

  /**
   * POST /invoices/:invoiceId/supplier-payments — outbound voucher settling a purchase bill (partial payments allowed).
   */
  async recordSupplierPayment(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const validated = RecordPaymentSchema.parse(req.body);
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const inv = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, inv.invoice_type as InvoiceType);
    if (inv.invoice_type !== INVOICE_TYPE_PURCHASE_INVOICE) {
      throw new ApiError(400, "Supplier payment only applies to PURCHASE_INVOICE documents", {
        code: ErrorCode.BAD_REQUEST,
      });
    }
    const row = await retryOnNumberClash(() =>
      outboundPaymentService.createOutbound(
        businessId,
        getUserId(req),
        {
          category: "PARTY_PAYMENT",
          amount: validated.amount,
          paymentMethod: validated.paymentMethod,
          referenceNumber: validated.referenceNumber,
          notes: validated.notes,
          partyId: inv.party_id,
          invoiceId: id,
          paidAt: validated.paidAt ? new Date(validated.paidAt) : undefined,
        },
        getUser(req).role
      )
    );
    const invAfter = await invoiceService.getInvoice(id, businessId);

    return ResponseHelper.created(
      res,
      {
        payment: {
          id: row.id,
          category: row.payment_category,
          paymentNumber: row.payment_number,
          partyId: row.party_id,
          invoiceId: row.invoice_id,
          amount: toMoneyString(row.amount),
          paymentMethod: row.payment_method,
          referenceNumber: row.reference_number,
          notes: row.notes,
          payeeName: row.payee_name,
          expenseCategory: row.expense_category,
          paidAt: row.paid_at,
          createdAt: row.created_at,
        },
        allocatedToThisInvoice: validated.amount,
        invoicePaidAmountAfter: toMoneyString(invAfter.paid_amount),
        partyId: inv.party_id,
      },
      "Supplier payment recorded successfully"
    );
  }

  /**
   * POST /invoices/:invoiceId/mark-sent — records SENT + WHATSAPP; builds WhatsApp body (provider stub until integrated).
   */
  async markInvoiceSent(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const validated = MarkInvoicePartyNotificationSchema.parse(req.body ?? {});
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const inv = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, inv.invoice_type as InvoiceType);

    const result = await invoiceCommunicationsService.sendInvoiceSharedWhatsApp(
      businessId,
      id,
      validated.metadata ?? null,
      getUserId(req),
      getUser(req).role
    );

    const message =
      result.delivery.outcome === "already_recorded_today"
        ? "Invoice shared notice already recorded today"
        : "Invoice shared notice recorded (WhatsApp delivery pending integration)";

    return ResponseHelper.success(res, result, message);
  }

  /**
   * POST /invoices/:invoiceId/mark-reminder — sends payment reminder email to party (or consignee email).
   */
  async markInvoiceReminder(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const validated = MarkInvoicePartyNotificationSchema.parse(req.body ?? {});
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const inv = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, inv.invoice_type as InvoiceType);

    const result = await invoiceCommunicationsService.sendPaymentReminderEmail(
      businessId,
      id,
      validated.metadata ?? null,
      getUserId(req),
      getUser(req).role
    );

    const message =
      result.delivery.outcome === "already_recorded_today"
        ? "Payment reminder already recorded today"
        : "Payment reminder email sent";

    return ResponseHelper.success(res, result, message);
  }

  /**
   * GET /invoices/:invoiceId/communications
   * Returns status flags and latest markers.
   */
  async getInvoiceCommunications(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const inv = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, inv.invoice_type as InvoiceType);

    const status = await invoiceCommunicationsService.getStatus(businessId, id);

    return ResponseHelper.success(res, status, "Invoice communications retrieved successfully");
  }

  async cancelInvoice(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const body = CancelInvoiceSchema.parse(req.body);
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const inv = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, inv.invoice_type as InvoiceType);
    const cancelled = await invoiceService.cancelInvoice(
      id,
      businessId,
      body.reason,
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toInvoiceResponseDto(cancelled),
      "Invoice cancelled successfully"
    );
  }

  /**
   * GET /invoices/:invoiceId/pdf
   * Returns invoice document download metadata for the invoice.
   */
  async getInvoicePDF(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const id = parsePathId(invoiceId, "invoiceId");
    const businessId = getBusinessId(req);
    const inv = await invoiceService.getInvoice(id, businessId);
    assertStaffInvoiceDocumentAccess(req, inv.invoice_type as InvoiceType);
    const result = await invoiceService.getInvoicePdfMetadata(id, businessId);

    if (!result.downloadUrl) {
      return ResponseHelper.success(
        res,
        {
          invoiceId: result.invoice.id,
          invoiceNumber: result.invoice.invoice_number,
          downloadUrl: null,
          format: "html",
          filename: `${result.invoice.invoice_number}.html`,
          templateId: result.templateId,
          templateVersion: result.templateVersion,
          message:
            "Invoice HTML generated but storage is not configured. Configure Supabase Storage to enable downloads.",
        },
        "Invoice document not available"
      );
    }

    return ResponseHelper.success(
      res,
      {
        invoiceId: result.invoice.id,
        invoiceNumber: result.invoice.invoice_number,
        downloadUrl: result.downloadUrl,
        format: "html",
        filename: `${result.invoice.invoice_number}.html`,
        generatedAt: result.generatedAt,
        templateId: result.templateId,
        templateVersion: result.templateVersion,
      },
      "Invoice document URL retrieved successfully"
    );
  }
}

export const invoiceController = new InvoiceController();

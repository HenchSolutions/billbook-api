import { Request, Response } from "express";
import {
  toInvoiceResponseDto,
  toInvoiceDetailResponseDto,
  toPaymentResponseDto,
} from "../../dtos/index.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { getSignedUrl } from "../../utils/storage.js";
import {
  CreateInvoiceSchema,
  RecordPaymentSchema,
  PaginationSchema,
  UpdateInvoiceSchema,
} from "../../utils/validation.js";
import { invoiceService } from "./service.js";

export class InvoiceController {
  async createInvoice(req: Request, res: Response) {
    const validated = CreateInvoiceSchema.parse(req.body);

    const invoice = await invoiceService.createInvoice(
      getBusinessId(req),
      validated.partyId,
      validated.invoiceDate,
      validated.dueDate,
      validated.items,
      validated.discountAmount,
      validated.discountPercent,
      validated.notes,
      getUserId(req),
      getUser(req).role
    );

    return ResponseHelper.created(
      res,
      toInvoiceResponseDto(invoice),
      "Invoice created successfully"
    );
  }

  async getInvoice(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const invoice = await invoiceService.getInvoice(parseInt(invoiceId), getBusinessId(req));
    return ResponseHelper.success(
      res,
      toInvoiceDetailResponseDto(invoice),
      "Invoice retrieved successfully"
    );
  }

  async listInvoices(req: Request, res: Response) {
    const validated = PaginationSchema.parse(req.query);
    const { status, startDate, endDate } = req.query;

    const result = await invoiceService.listInvoices(getBusinessId(req), {
      status: status as string | undefined,
      startDate: startDate as string | undefined,
      endDate: endDate as string | undefined,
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
      },
      "Invoices retrieved successfully"
    );
  }

  async updateInvoice(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const validated = UpdateInvoiceSchema.parse(req.body);
    const updated = await invoiceService.updateInvoice(
      parseInt(invoiceId),
      getBusinessId(req),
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
    const finalized = await invoiceService.finalizeInvoice(
      parseInt(invoiceId),
      getBusinessId(req),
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

    const payment = await invoiceService.recordPayment(
      parseInt(invoiceId),
      getBusinessId(req),
      validated.amount,
      validated.paymentMethod,
      getUserId(req),
      validated.referenceNumber,
      validated.notes,
      getUser(req).role
    );

    return ResponseHelper.created(
      res,
      toPaymentResponseDto(payment),
      "Payment recorded successfully"
    );
  }

  async cancelInvoice(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const cancelled = await invoiceService.cancelInvoice(
      parseInt(invoiceId),
      getBusinessId(req),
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
   * Returns PDF download metadata for the invoice.
   * In v1 this returns a signed URL / storage path if available;
   * actual PDF generation can be plugged into a renderer service later.
   */
  async getInvoicePDF(req: Request, res: Response) {
    const { invoiceId } = req.params;
    const invoice = await invoiceService.getInvoice(parseInt(invoiceId), getBusinessId(req));

    // In v1, check if a pre-generated PDF exists via storage_path
    if (invoice.storage_path) {
      // Attempt to generate a signed download URL from Supabase Storage
      const signedUrl = await getSignedUrl(invoice.storage_path);

      return ResponseHelper.success(
        res,
        {
          invoiceId: invoice.id,
          invoiceNumber: invoice.invoice_number,
          downloadUrl: signedUrl ?? invoice.storage_path,
          format: "pdf",
          generatedAt: new Date().toISOString(),
        },
        "Invoice PDF URL retrieved successfully"
      );
    }

    // No PDF generated yet — return the invoice data for client-side rendering
    return ResponseHelper.success(
      res,
      {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoice_number,
        downloadUrl: null,
        format: "pdf",
        message: "PDF not yet generated. Use invoice detail data for client-side rendering.",
      },
      "Invoice PDF not yet available"
    );
  }
}

export const invoiceController = new InvoiceController();

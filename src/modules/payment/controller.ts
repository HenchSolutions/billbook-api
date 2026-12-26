import { Request, Response } from "express";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { retryOnNumberClash } from "../../utils/retry-number-clash.js";
import { parsePathId } from "../../utils/route-params.js";
import {
  CreateOutboundPaymentSchema,
  ListOutboundPaymentsQuerySchema,
} from "../../utils/validation/index.js";
import { outboundPaymentService } from "./service.js";

export class OutboundPaymentController {
  async create(req: Request, res: Response) {
    const v = CreateOutboundPaymentSchema.parse(req.body);
    const paidAt = v.paidAt ? new Date(v.paidAt) : undefined;
    const row = await retryOnNumberClash(() =>
      outboundPaymentService.createOutbound(
        getBusinessId(req),
        getUserId(req),
        {
          category: v.category,
          amount: v.amount,
          paymentMethod: v.paymentMethod,
          referenceNumber: v.referenceNumber,
          notes: v.notes,
          partyId: v.partyId,
          invoiceId: v.invoiceId,
          payeeName: v.payeeName,
          expenseCategory: v.expenseCategory,
          paidAt,
        },
        getUser(req).role
      )
    );
    return ResponseHelper.created(
      res,
      {
        id: row.id,
        category: row.payment_category,
        paymentNumber: row.payment_number,
        partyId: row.party_id,
        invoiceId: row.invoice_id,
        amount: row.amount,
        paymentMethod: row.payment_method,
        referenceNumber: row.reference_number,
        notes: row.notes,
        payeeName: row.payee_name,
        expenseCategory: row.expense_category,
        paidAt: row.paid_at,
        createdAt: row.created_at,
      },
      "Outbound payment recorded"
    );
  }

  async cancel(req: Request, res: Response) {
    const row = await outboundPaymentService.cancelOutbound(
      parsePathId(req.params.paymentId, "paymentId"),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      { id: row.id, paymentNumber: row.payment_number, cancelledAt: row.cancelled_at },
      "Payment cancelled"
    );
  }

  async list(req: Request, res: Response) {
    const q = ListOutboundPaymentsQuerySchema.parse(req.query);
    const businessId = getBusinessId(req);
    const { payments, total } = await outboundPaymentService.listOutbound(businessId, {
      category: q.category,
      partyId: q.partyId,
      limit: q.pageSize,
      offset: (q.page - 1) * q.pageSize,
    });
    return ResponseHelper.success(
      res,
      { payments, page: q.page, pageSize: q.pageSize, count: total },
      "Outbound payments retrieved"
    );
  }

  async getPdf(req: Request, res: Response) {
    const { paymentId } = req.params;
    const meta = await outboundPaymentService.getOutboundPdfMetadata(
      parsePathId(paymentId, "paymentId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(res, meta, "Payment voucher PDF");
  }
}

export const outboundPaymentController = new OutboundPaymentController();

import { Request, Response } from "express";
import { toReceiptDetailDto } from "../../dtos/receipt.dto.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { retryOnNumberClash } from "../../utils/retry-number-clash.js";
import { parsePathId } from "../../utils/route-params.js";
import {
  CreateReceiptSchema,
  ListReceiptsQuerySchema,
  SetReceiptAllocationsSchema,
} from "../../utils/validation/index.js";
import { receiptService } from "./service.js";

export class ReceiptController {
  async createReceipt(req: Request, res: Response) {
    const validated = CreateReceiptSchema.parse(req.body);
    const businessId = getBusinessId(req);
    const receivedAt = validated.receivedAt ? new Date(validated.receivedAt) : undefined;
    const receipt = await retryOnNumberClash(() =>
      receiptService.createReceipt(
        businessId,
        validated.partyId,
        getUserId(req),
        {
          totalAmount: validated.totalAmount,
          paymentMethod: validated.paymentMethod,
          referenceNumber: validated.referenceNumber,
          notes: validated.notes,
          receivedAt,
          allocations: validated.allocations,
          openingBalanceSettlementAmount: validated.openingBalanceSettlementAmount,
        },
        getUser(req).role
      )
    );
    return ResponseHelper.created(res, toReceiptDetailDto(receipt), "Receipt created successfully");
  }

  async listReceipts(req: Request, res: Response) {
    const q = ListReceiptsQuerySchema.parse(req.query);
    const businessId = getBusinessId(req);
    const { receipts, total } = await receiptService.listReceipts(businessId, {
      partyId: q.partyId,
      limit: q.pageSize,
      offset: (q.page - 1) * q.pageSize,
    });
    return ResponseHelper.success(
      res,
      { receipts, page: q.page, pageSize: q.pageSize, count: total },
      "Receipts retrieved successfully"
    );
  }

  async getReceiptPdf(req: Request, res: Response) {
    const { receiptId } = req.params;
    const meta = await receiptService.getReceiptPdfMetadata(
      parsePathId(receiptId, "receiptId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(res, meta, "Receipt PDF");
  }

  async getReceipt(req: Request, res: Response) {
    const { receiptId } = req.params;
    const businessId = getBusinessId(req);
    const id = parsePathId(receiptId, "receiptId");
    const receipt = await receiptService.getOwnedReceipt(id, businessId);
    const openInvoices = await receiptService.listPartyOpenInvoices(businessId, receipt.party_id);
    return ResponseHelper.success(
      res,
      {
        ...toReceiptDetailDto(receipt),
        openInvoicesForParty: openInvoices,
      },
      "Receipt retrieved successfully"
    );
  }

  async cancelReceipt(req: Request, res: Response) {
    const receipt = await receiptService.cancelReceipt(
      parsePathId(req.params.receiptId, "receiptId"),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(res, toReceiptDetailDto(receipt), "Receipt cancelled");
  }

  async setAllocations(req: Request, res: Response) {
    const { receiptId } = req.params;
    const validated = SetReceiptAllocationsSchema.parse(req.body);
    const businessId = getBusinessId(req);
    const id = parsePathId(receiptId, "receiptId");
    const receipt = await receiptService.setReceiptAllocations(
      id,
      businessId,
      getUserId(req),
      validated.allocations,
      getUser(req).role,
      {
        openingBalanceSettlementAmount: validated.openingBalanceSettlementAmount,
      }
    );
    const openInvoices = await receiptService.listPartyOpenInvoices(businessId, receipt.party_id);
    return ResponseHelper.success(
      res,
      {
        ...toReceiptDetailDto(receipt),
        openInvoicesForParty: openInvoices,
      },
      "Receipt allocations updated"
    );
  }
}

export const receiptController = new ReceiptController();

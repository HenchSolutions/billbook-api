import { Request, Response } from "express";
import { toCreditNoteDetailDto, toCreditNoteResponseDto } from "../../dtos/index.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { retryOnNumberClash } from "../../utils/retry-number-clash.js";
import { parsePathId } from "../../utils/route-params.js";
import {
  CreditNoteSchema,
  limitQuery,
  offsetQuery,
  SetCreditNoteAllocationsSchema,
} from "../../utils/validation/index.js";
import { creditNoteService } from "./service.js";

export class CreditNoteController {
  async createCreditNote(req: Request, res: Response) {
    const validated = CreditNoteSchema.parse(req.body);

    const creditNote = await retryOnNumberClash(() =>
      creditNoteService.createCreditNote(
        getBusinessId(req),
        getUserId(req),
        validated.invoiceId,
        validated.amount,
        validated.reason,
        getUser(req).role
      )
    );

    const detail = await creditNoteService.getCreditNote(creditNote.id, getBusinessId(req));
    return ResponseHelper.created(
      res,
      toCreditNoteDetailDto(detail),
      "Credit note created successfully"
    );
  }

  async getCreditNote(req: Request, res: Response) {
    const { creditNoteId } = req.params;
    const cn = await creditNoteService.getCreditNote(
      parsePathId(creditNoteId, "creditNoteId"),
      getBusinessId(req)
    );
    const partyId = cn.invoice?.party_id;
    const openInvoices =
      partyId != null
        ? await creditNoteService.listPartyOpenSaleInvoices(getBusinessId(req), partyId)
        : [];
    return ResponseHelper.success(
      res,
      {
        ...toCreditNoteDetailDto(cn),
        openInvoicesForParty: openInvoices,
      },
      "Credit note retrieved successfully"
    );
  }

  async listCreditNotes(req: Request, res: Response) {
    const invoiceIdRaw = req.query.invoiceId;
    const limit = limitQuery(50).parse(req.query.limit as string | undefined);
    const offset = offsetQuery.parse(req.query.offset as string | undefined);
    let creditNotes;
    if (invoiceIdRaw != null && String(invoiceIdRaw).trim() !== "") {
      const invoiceId = Number(invoiceIdRaw);
      if (!Number.isFinite(invoiceId) || invoiceId <= 0) {
        return ResponseHelper.success(
          res,
          { creditNotes: [], count: 0 },
          "Credit notes retrieved successfully"
        );
      }
      creditNotes = await creditNoteService.listCreditNotesByInvoice(invoiceId, getBusinessId(req));
    } else {
      creditNotes = await creditNoteService.listCreditNotes(getBusinessId(req), limit, offset);
    }
    return ResponseHelper.success(
      res,
      {
        creditNotes: creditNotes.map((cn) => toCreditNoteResponseDto(cn, cn.allocations)),
        count: creditNotes.length,
      },
      "Credit notes retrieved successfully"
    );
  }

  async setAllocations(req: Request, res: Response) {
    const { creditNoteId } = req.params;
    const validated = SetCreditNoteAllocationsSchema.parse(req.body);
    const businessId = getBusinessId(req);
    const id = parsePathId(creditNoteId, "creditNoteId");
    const cn = await creditNoteService.setCreditNoteAllocations(
      id,
      businessId,
      getUserId(req),
      validated.allocations,
      getUser(req).role
    );
    const partyId = cn.invoice?.party_id;
    const openInvoices =
      partyId != null ? await creditNoteService.listPartyOpenSaleInvoices(businessId, partyId) : [];
    return ResponseHelper.success(
      res,
      {
        ...toCreditNoteDetailDto(cn),
        openInvoicesForParty: openInvoices,
      },
      "Credit note allocations updated"
    );
  }

  async deleteCreditNote(req: Request, res: Response) {
    const { creditNoteId } = req.params;
    const deleted = await creditNoteService.deleteCreditNote(
      parsePathId(creditNoteId, "creditNoteId"),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toCreditNoteResponseDto(deleted, []),
      "Credit note deleted successfully"
    );
  }
}

export const creditNoteController = new CreditNoteController();

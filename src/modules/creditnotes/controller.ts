import { Request, Response } from "express";
import { toCreditNoteResponseDto } from "../../dtos/index.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { parsePathId } from "../../utils/route-params.js";
import { CreditNoteSchema, limitQuery, offsetQuery } from "../../utils/validation/index.js";
import { creditNoteService } from "./service.js";

export class CreditNoteController {
  async createCreditNote(req: Request, res: Response) {
    const validated = CreditNoteSchema.parse(req.body);

    const creditNote = await creditNoteService.createCreditNote(
      getBusinessId(req),
      getUserId(req),
      validated.invoiceId,
      validated.amount,
      validated.reason,
      validated.affectsInventory,
      getUser(req).role
    );

    return ResponseHelper.created(
      res,
      toCreditNoteResponseDto(creditNote),
      "Credit note created successfully"
    );
  }

  async getCreditNote(req: Request, res: Response) {
    const { creditNoteId } = req.params;
    const cn = await creditNoteService.getCreditNote(
      parsePathId(creditNoteId, "creditNoteId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(
      res,
      toCreditNoteResponseDto(cn),
      "Credit note retrieved successfully"
    );
  }

  async listCreditNotes(req: Request, res: Response) {
    const { invoiceId } = req.query;
    const limit = limitQuery().parse(req.query.limit as string | undefined);
    const offset = offsetQuery.parse(req.query.offset as string | undefined);

    let creditNotes;
    if (invoiceId) {
      creditNotes = await creditNoteService.listCreditNotesByInvoice(
        parsePathId(String(invoiceId), "invoiceId"),
        getBusinessId(req)
      );
    } else {
      creditNotes = await creditNoteService.listCreditNotes(getBusinessId(req), limit, offset);
    }

    return ResponseHelper.success(
      res,
      { creditNotes: creditNotes.map(toCreditNoteResponseDto), count: creditNotes.length },
      "Credit notes retrieved successfully"
    );
  }

  async finalizeCreditNote(req: Request, res: Response) {
    const { creditNoteId } = req.params;
    const finalized = await creditNoteService.finalizeCreditNote(
      parsePathId(creditNoteId, "creditNoteId"),
      getBusinessId(req),
      getUserId(req),
      getUser(req).role
    );
    return ResponseHelper.success(
      res,
      toCreditNoteResponseDto(finalized),
      "Credit note finalized successfully"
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
      toCreditNoteResponseDto(deleted),
      "Credit note deleted successfully"
    );
  }
}

export const creditNoteController = new CreditNoteController();

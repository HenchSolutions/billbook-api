import { Request, Response } from "express";
import { toPartyResponseDto } from "../../dtos/index.js";
import { moneyAdd, moneySubtract, toMoneyString } from "../../utils/money.js";
import { renderPartyStatementPdf } from "../../utils/party-statement-pdf.js";
import { getClientIp } from "../../utils/request-context.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { parsePathId } from "../../utils/route-params.js";
import { getSignedUrl, uploadFile } from "../../utils/storage.js";
import {
  ListPartiesQuerySchema,
  PartySchema,
  PartyStatementQuerySchema,
  RecordPaymentSchema,
} from "../../utils/validation/index.js";
import { businessService } from "../business/service.js";
import { partyLedgerService } from "./ledger.service.js";
import { partyService } from "./service.js";

export class PartyController {
  async createParty(req: Request, res: Response) {
    const validated = PartySchema.parse(req.body);

    const party = await partyService.createParty(
      getBusinessId(req),
      getUserId(req),
      validated,
      getUser(req).role,
      { createdIp: getClientIp(req) }
    );

    return ResponseHelper.created(res, toPartyResponseDto(party), "Party created successfully");
  }

  async getParty(req: Request, res: Response) {
    const { partyId } = req.params;
    const party = await partyService.getParty(parsePathId(partyId, "partyId"), getBusinessId(req));
    return ResponseHelper.success(res, toPartyResponseDto(party), "Party retrieved successfully");
  }

  async listParties(req: Request, res: Response) {
    const query = ListPartiesQuerySchema.parse(req.query);
    const parties = await partyService.listParties(getBusinessId(req), {
      type: query.type,
      includeInactive: query.includeInactive,
      search: query.search,
      limit: query.limit,
      offset: query.offset,
    });
    return ResponseHelper.success(
      res,
      { parties: parties.map(toPartyResponseDto), count: parties.length },
      "Parties retrieved successfully"
    );
  }

  async updateParty(req: Request, res: Response) {
    const { partyId } = req.params;
    const validated = PartySchema.partial().parse(req.body);
    const updated = await partyService.updateParty(
      parsePathId(partyId, "partyId"),
      getBusinessId(req),
      validated,
      getUserId(req),
      getUser(req).role,
      { updatedIp: getClientIp(req) }
    );
    return ResponseHelper.success(res, toPartyResponseDto(updated), "Party updated successfully");
  }

  async getPartyLedger(req: Request, res: Response) {
    const { partyId } = req.params;
    const ledger = await partyLedgerService.getPartyLedger(
      parsePathId(partyId, "partyId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(res, ledger, "Party ledger retrieved successfully");
  }

  async getPartyBalance(req: Request, res: Response) {
    const { partyId } = req.params;
    const balance = await partyLedgerService.getPartyBalance(
      parsePathId(partyId, "partyId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(res, balance, "Party balance retrieved successfully");
  }

  async recordAdvancePayment(req: Request, res: Response) {
    const { partyId } = req.params;
    const validated = RecordPaymentSchema.parse(req.body);

    const receipt = await partyService.recordAdvancePayment(
      getBusinessId(req),
      parsePathId(partyId, "partyId"),
      getUserId(req),
      validated.amount,
      validated.paymentMethod,
      validated.referenceNumber,
      validated.notes,
      getUser(req).role
    );

    let allocSum = "0.00";
    for (const a of receipt.allocations ?? []) {
      allocSum = moneyAdd(allocSum, toMoneyString(a.amount));
    }
    const total = toMoneyString(receipt.total_amount);

    return ResponseHelper.created(
      res,
      {
        id: receipt.id,
        receiptNumber: receipt.receipt_number,
        partyId: receipt.party_id,
        totalAmount: total,
        allocatedAmount: allocSum,
        unallocatedAmount: moneySubtract(total, allocSum),
        paymentMethod: receipt.payment_method,
        referenceNumber: receipt.reference_number,
        notes: receipt.notes,
        receivedAt: receipt.received_at,
        createdAt: receipt.created_at,
      },
      "Advance recorded as receipt (tag to invoices later)"
    );
  }

  async getPartyStatement(req: Request, res: Response) {
    const { partyId } = req.params;

    const validated = PartyStatementQuerySchema.parse(req.query);
    const start = validated.startDate ? new Date(validated.startDate) : new Date(0);
    const end = validated.endDate ? new Date(validated.endDate) : new Date();
    const fmt = validated.format;

    const businessId = getBusinessId(req);

    // Ownership checks + metadata for PDF.
    const [business, party] = await Promise.all([
      businessService.getBusinessProfile(businessId),
      partyService.getParty(parsePathId(partyId, "partyId"), businessId),
    ]);

    const statement = await partyLedgerService.getStatementRange(
      businessId,
      parsePathId(partyId, "partyId"),
      start,
      end
    );

    if (fmt === "pdf") {
      const pdfBytes = await renderPartyStatementPdf({
        business: {
          name: business.name,
          gstin: business.gstin,
          email: business.email,
          phone: business.phone,
          street: business.street,
          area: business.area,
          city: business.city,
          state: business.state,
          pincode: business.pincode,
          country: business.country,
        },
        party: {
          name: party.name,
          gstin: party.gstin,
          email: party.email,
          phone: party.phone,
          address: party.address,
          city: party.city,
          state: party.state,
          postalCode: party.postal_code,
        },
        period: { startDate: statement.period.startDate, endDate: statement.period.endDate },
        openingBalance: statement.openingBalance,
        closingBalance: statement.closingBalance,
        totals: statement.totals,
        entries: statement.entries.map((e) => ({
          createdAt: e.createdAt,
          entryType: e.entryType,
          referenceType: e.referenceType,
          referenceId: e.referenceId,
          debitAmount: e.debitAmount,
          creditAmount: e.creditAmount,
          runningBalance: e.runningBalance,
        })),
      });

      const startKey = statement.period.startDate.toISOString().slice(0, 10);
      const endKey = statement.period.endDate.toISOString().slice(0, 10);
      const generatedAtMs = Date.now();
      const storagePath = `statements/${businessId}/${party.id}/statement-${startKey}-${endKey}-${generatedAtMs}.pdf`;

      const storedPath = await uploadFile(storagePath, Buffer.from(pdfBytes), "application/pdf");
      if (!storedPath) {
        return ResponseHelper.success(
          res,
          {
            partyId: party.id,
            downloadUrl: null,
            format: "pdf",
            storageConfigured: false,
            period: statement.period,
            openingBalance: statement.openingBalance,
            closingBalance: statement.closingBalance,
            totals: statement.totals,
          },
          "Party statement generated"
        );
      }

      const signedUrl = await getSignedUrl(storedPath);

      return ResponseHelper.success(
        res,
        {
          partyId: party.id,
          downloadUrl: signedUrl ?? storedPath,
          format: "pdf",
          storageConfigured: true,
          generatedAt: new Date().toISOString(),
          period: statement.period,
          openingBalance: statement.openingBalance,
          closingBalance: statement.closingBalance,
          totals: statement.totals,
        },
        "Party statement generated"
      );
    }

    return ResponseHelper.success(
      res,
      {
        partyId: parsePathId(partyId, "partyId"),
        openingBalance: statement.openingBalance,
        closingBalance: statement.closingBalance,
        totals: statement.totals,
        entries: statement.entries,
        period: statement.period,
      },
      "Party statement retrieved successfully"
    );
  }
}

export const partyController = new PartyController();

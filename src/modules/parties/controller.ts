import { Request, Response } from "express";
import { toPartyConsigneeResponseDto, toPartyResponseDto } from "../../dtos/index.js";
import { renderPartyStatementPdf } from "../../utils/party-statement-pdf.js";
import {
  receiptTaggedDisplayAmounts,
  sumReceiptInvoiceAllocationAmounts,
} from "../../utils/receipt-totals.js";
import { getClientIp } from "../../utils/request-context.js";
import { getBusinessId, getUserId, getUser } from "../../utils/request.helpers.js";
import { ResponseHelper } from "../../utils/response.helper.js";
import { retryOnNumberClash } from "../../utils/retry-number-clash.js";
import { parsePathId } from "../../utils/route-params.js";
import { getSignedUrl, uploadFile } from "../../utils/storage.js";
import {
  ListPartiesQuerySchema,
  PartyBalancesQuerySchema,
  PartyConsigneeSchema,
  PartySchema,
  UpdatePartySchema,
  PartyStatementQuerySchema,
  RecordPaymentSchema,
} from "../../utils/validation/index.js";
import { businessService } from "../business/service.js";
import { partyLedgerService } from "./ledger.service.js";
import { partyService } from "./service.js";

export class PartyController {
  async createParty(req: Request, res: Response) {
    const validated = PartySchema.parse(req.body);

    const party = await retryOnNumberClash(() =>
      partyService.createParty(getBusinessId(req), getUserId(req), validated, getUser(req).role, {
        createdIp: getClientIp(req),
      })
    );

    return ResponseHelper.created(res, toPartyResponseDto(party), "Party created successfully");
  }

  async getParty(req: Request, res: Response) {
    const { partyId } = req.params;
    const id = parsePathId(partyId, "partyId");
    const party = await partyService.getParty(id, getBusinessId(req));
    const consignees = await partyService.listPartyConsignees(id, getBusinessId(req));
    return ResponseHelper.success(
      res,
      toPartyResponseDto(party, consignees),
      "Party retrieved successfully"
    );
  }

  async listParties(req: Request, res: Response) {
    const query = ListPartiesQuerySchema.parse(req.query);
    const result = await partyService.listParties(getBusinessId(req), {
      type: query.type,
      includeInactive: query.includeInactive,
      search: query.search,
      limit: query.limit,
      offset: query.offset,
    });
    return ResponseHelper.success(
      res,
      {
        parties: result.parties.map((p) => toPartyResponseDto(p)),
        count: result.parties.length,
        total: result.total,
      },
      "Parties retrieved successfully"
    );
  }

  async updateParty(req: Request, res: Response) {
    const { partyId } = req.params;
    const validated = UpdatePartySchema.parse(req.body);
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

  async listPartyConsignees(req: Request, res: Response) {
    const { partyId } = req.params;
    const rows = await partyService.listPartyConsignees(
      parsePathId(partyId, "partyId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(
      res,
      { consignees: rows.map(toPartyConsigneeResponseDto) },
      "Consignees retrieved successfully"
    );
  }

  async createPartyConsignee(req: Request, res: Response) {
    const { partyId } = req.params;
    const validated = PartyConsigneeSchema.parse(req.body);
    const created = await partyService.createPartyConsignee(
      parsePathId(partyId, "partyId"),
      getBusinessId(req),
      validated
    );
    return ResponseHelper.created(
      res,
      toPartyConsigneeResponseDto(created),
      "Consignee created successfully"
    );
  }

  async updatePartyConsignee(req: Request, res: Response) {
    const { partyId, consigneeId } = req.params;
    const validated = PartyConsigneeSchema.partial().parse(req.body);
    const updated = await partyService.updatePartyConsignee(
      parsePathId(partyId, "partyId"),
      parsePathId(consigneeId, "consigneeId"),
      getBusinessId(req),
      validated
    );
    return ResponseHelper.success(
      res,
      toPartyConsigneeResponseDto(updated),
      "Consignee updated successfully"
    );
  }

  async deletePartyConsignee(req: Request, res: Response) {
    const { partyId, consigneeId } = req.params;
    await partyService.deletePartyConsignee(
      parsePathId(partyId, "partyId"),
      parsePathId(consigneeId, "consigneeId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(res, null, "Consignee deleted successfully");
  }

  async getPartyLedger(req: Request, res: Response) {
    const { partyId } = req.params;
    const ledger = await partyLedgerService.getPartyLedger(
      parsePathId(partyId, "partyId"),
      getBusinessId(req)
    );
    return ResponseHelper.success(res, ledger, "Party ledger retrieved successfully");
  }

  async getPartyBalances(req: Request, res: Response) {
    const { ids } = PartyBalancesQuerySchema.parse(req.query);
    const balances = await partyLedgerService.getCurrentBalances(getBusinessId(req), ids);
    return ResponseHelper.success(res, { balances }, "Party balances retrieved successfully");
  }

  async getPartyBalance(req: Request, res: Response) {
    const { partyId } = req.params;
    const id = parsePathId(partyId, "partyId");
    await partyService.getParty(id, getBusinessId(req));
    const balance = await partyLedgerService.getPartyBalance(id, getBusinessId(req));
    return ResponseHelper.success(res, balance, "Party balance retrieved successfully");
  }

  async recordAdvancePayment(req: Request, res: Response) {
    const { partyId } = req.params;
    const validated = RecordPaymentSchema.parse(req.body);

    const receipt = await retryOnNumberClash(() =>
      partyService.recordAdvancePayment(
        getBusinessId(req),
        parsePathId(partyId, "partyId"),
        getUserId(req),
        validated.amount,
        validated.paymentMethod,
        validated.referenceNumber,
        validated.notes,
        getUser(req).role
      )
    );

    const allocSum = sumReceiptInvoiceAllocationAmounts(receipt.allocations ?? []);
    const { totalAmount, allocatedAmount, unallocatedAmount, openingBalanceSettlementAmount } =
      receiptTaggedDisplayAmounts({
        totalAmount: receipt.total_amount,
        invoiceAllocationsSum: allocSum,
        openingBalanceSettlementAmount: receipt.opening_balance_settlement_amount,
      });

    return ResponseHelper.created(
      res,
      {
        id: receipt.id,
        receiptNumber: receipt.receipt_number,
        partyId: receipt.party_id,
        totalAmount,
        allocatedAmount,
        unallocatedAmount,
        openingBalanceSettlementAmount,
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
          entryDate: e.entryDate,
          entryType: e.entryType,
          referenceType: e.referenceType,
          documentNumber: e.documentNumber,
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

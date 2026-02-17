import { eq } from "drizzle-orm";
import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { parties, payments } from "../../db/schema/index.js";
import {
  moneyCompare,
  moneyIsZero,
  moneyNegate,
  moneySubtract,
  toMoneyString,
  moneyIsNegative,
} from "../../utils/money.js";
import { PartySchema } from "../../utils/validation.js";
import { auditService } from "../audit/service.js";
import { partyLedgerService } from "./ledger.service.js";
import { partyRepository } from "./repository.js";

export class PartyService {
  async createParty(
    businessId: number,
    userId: number,
    data: z.infer<typeof PartySchema>,
    actorRole?: string
  ) {
    const party = await partyRepository.transaction(async (tx) => {
      const created = await partyRepository.createParty(
        {
          businessId,
          name: data.name,
          type: data.type,
          gstin: data.gstin ?? undefined,
          email: data.email,
          phone: data.phone,
          address: data.address,
          city: data.city,
          state: data.state,
          postalCode: data.postalCode,
          openingBalance: data.openingBalance,
        },
        tx
      );

      const opening = toMoneyString(created.opening_balance);
      await partyLedgerService.appendEntry(
        {
          businessId,
          partyId: created.id,
          entryType: "OPENING_BALANCE",
          referenceType: "PARTY",
          referenceId: created.id,
          debitAmount: moneyIsNegative(opening) ? null : opening,
          creditAmount: moneyIsNegative(opening) ? toMoneyString(moneyNegate(opening)) : null,
          createdAt: created.created_at,
        },
        tx
      );

      return created;
    });

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "PARTY",
      party.id,
      {
        name: data.name,
        type: data.type,
      },
      actorRole
    );

    return party;
  }

  async getParty(partyId: number, businessId: number) {
    const party = await partyRepository.findOne([
      eq(parties.id, partyId),
      eq(parties.business_id, businessId),
    ]);
    if (!party) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    return party;
  }

  async listParties(businessId: number, type?: string) {
    return partyRepository.getPartiesByBusiness(businessId, type);
  }

  async updateParty(
    partyId: number,
    businessId: number,
    updates: Partial<z.infer<typeof PartySchema>>,
    userId: number,
    actorRole?: string
  ) {
    const party = await partyRepository.findOne([
      eq(parties.id, partyId),
      eq(parties.business_id, businessId),
    ]);
    if (!party) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });

    const oldOpening = toMoneyString(party.opening_balance);
    const newOpening =
      updates.openingBalance !== undefined ? toMoneyString(updates.openingBalance) : oldOpening;
    const openingDelta = moneySubtract(newOpening, oldOpening);

    const updated = await partyRepository.transaction(async (tx) => {
      const saved = await partyRepository.update(
        partyId,
        {
          name: updates.name ?? party.name,
          type: updates.type ?? party.type,
          gstin: updates.gstin ?? party.gstin,
          email: updates.email ?? party.email,
          phone: updates.phone ?? party.phone,
          address: updates.address ?? party.address,
          city: updates.city ?? party.city,
          state: updates.state ?? party.state,
          postal_code: updates.postalCode ?? party.postal_code,
          opening_balance: newOpening,
          updated_at: new Date(),
        },
        tx
      );
      if (!saved) return saved;

      // Append-only opening balance adjustment if opening balance changed.
      // This preserves ledger immutability while keeping parties.opening_balance aligned.
      if (updates.openingBalance !== undefined && !moneyIsZero(openingDelta)) {
        const debit = moneyCompare(openingDelta, "0.00") > 0 ? toMoneyString(openingDelta) : null;
        const credit =
          moneyCompare(openingDelta, "0.00") < 0 ? toMoneyString(moneyNegate(openingDelta)) : null;
        await partyLedgerService.appendEntry(
          {
            businessId,
            partyId,
            entryType: "OPENING_BALANCE",
            referenceType: "PARTY_OPENING_ADJUSTMENT",
            referenceId: partyId,
            debitAmount: debit,
            creditAmount: credit,
            createdAt: new Date(),
          },
          tx
        );
      }

      return saved;
    });
    if (!updated) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });

    await auditService.logAction(
      businessId,
      userId,
      "UPDATE",
      "PARTY",
      partyId,
      {
        changes: updates,
      },
      actorRole
    );

    return updated;
  }

  async deleteParty(partyId: number, businessId: number, userId: number, actorRole?: string) {
    const party = await partyRepository.findOne([
      eq(parties.id, partyId),
      eq(parties.business_id, businessId),
    ]);
    if (!party) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    const deleted = await partyRepository.deleteParty(partyId);
    if (!deleted) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    await auditService.logAction(
      businessId,
      userId,
      "DELETE",
      "PARTY",
      partyId,
      undefined,
      actorRole
    );
    return deleted;
  }

  /**
   * Record an advance/on-account payment for a party (no invoice linkage).
   * Ledger rule: PAYMENT => CREDIT entry.
   */
  async recordAdvancePayment(
    businessId: number,
    partyId: number,
    userId: number,
    amount: string,
    paymentMethod: string,
    referenceNumber?: string,
    notes?: string,
    actorRole?: string
  ) {
    const party = await this.getParty(partyId, businessId);

    const payment = await partyRepository.transaction(async (tx) => {
      const inserted = await tx
        .insert(payments)
        .values({
          business_id: businessId,
          party_id: party.id,
          invoice_id: null,
          amount,
          payment_method: paymentMethod,
          reference_number: referenceNumber,
          notes,
        })
        .returning();

      const p = inserted[0];

      await partyLedgerService.appendEntry(
        {
          businessId,
          partyId: party.id,
          entryType: "PAYMENT",
          referenceType: "PAYMENT",
          referenceId: p.id,
          creditAmount: amount,
          createdAt: p.created_at,
        },
        tx
      );

      return p;
    });

    await auditService.logAction(
      businessId,
      userId,
      "CREATE",
      "PAYMENT",
      payment.id,
      {
        partyId,
        amount,
        paymentMethod,
        invoiceId: null,
      },
      actorRole
    );

    return payment;
  }
}

export const partyService = new PartyService();

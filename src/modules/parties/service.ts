import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { payments } from "../../db/schema/index.js";
import {
  moneyCompare,
  moneyIsZero,
  moneyNegate,
  moneySubtract,
  toMoneyString,
  moneyIsNegative,
} from "../../utils/money.js";
import { PartySchema } from "../../utils/validation/index.js";
import { auditService } from "../audit/service.js";
import { partyLedgerService } from "./ledger.service.js";
import { partyRepository } from "./repository.js";

export class PartyService {
  private buildPartyAuditChanges(
    party: {
      name: string;
      type: string;
      gstin: string | null;
      email: string | null;
      phone: string | null;
      address: string | null;
      city: string | null;
      state: string | null;
      postal_code: string | null;
      opening_balance: string | null;
      is_active: boolean;
    },
    updates: Partial<z.infer<typeof PartySchema>>,
    oldOpening: string,
    newOpening: string
  ): Record<string, unknown> {
    const changes: Record<string, unknown> = {};

    if (updates.name !== undefined && updates.name !== party.name) changes.name = updates.name;
    if (updates.type !== undefined && updates.type !== party.type) changes.type = updates.type;
    if (updates.gstin !== undefined && updates.gstin !== party.gstin) changes.gstin = updates.gstin;
    if (updates.email !== undefined && updates.email !== party.email) changes.email = updates.email;
    if (updates.phone !== undefined && updates.phone !== party.phone) changes.phone = updates.phone;
    if (updates.address !== undefined && updates.address !== party.address)
      changes.address = updates.address;
    if (updates.city !== undefined && updates.city !== party.city) changes.city = updates.city;
    if (updates.state !== undefined && updates.state !== party.state) changes.state = updates.state;
    if (updates.postalCode !== undefined && updates.postalCode !== party.postal_code)
      changes.postalCode = updates.postalCode;
    if (updates.openingBalance !== undefined && newOpening !== oldOpening)
      changes.openingBalance = newOpening;
    if (updates.isActive !== undefined && updates.isActive !== party.is_active)
      changes.isActive = updates.isActive;

    return changes;
  }

  async createParty(
    businessId: number,
    userId: number,
    data: z.infer<typeof PartySchema>,
    actorRole?: string,
    opts?: { createdIp?: string }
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
          contactPersonName: data.contactPersonName ?? undefined,
          contactPersonMobile: data.contactPersonMobile ?? undefined,
          createdBy: userId,
          createdIp: opts?.createdIp ?? undefined,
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
    const party = await partyRepository.getPartyByIdAndBusiness(partyId, businessId, {
      includeInactive: true,
    });
    if (!party) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });
    return party;
  }

  async listParties(
    businessId: number,
    opts?: {
      type?: string;
      includeInactive?: boolean;
      search?: string;
      limit?: number;
      offset?: number;
    }
  ) {
    const limit = opts?.limit ?? 100;
    const offset = opts?.offset ?? 0;
    return partyRepository.getPartiesByBusiness(businessId, opts?.type, limit, offset, {
      includeInactive: opts?.includeInactive ?? false,
      search: opts?.search,
    });
  }

  async updateParty(
    partyId: number,
    businessId: number,
    updates: Partial<z.infer<typeof PartySchema>>,
    userId: number,
    actorRole?: string,
    opts?: { updatedIp?: string }
  ) {
    const party = await partyRepository.getPartyByIdAndBusiness(partyId, businessId, {
      includeInactive: true,
    });
    if (!party) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });

    const isActiveDefined = updates.isActive !== undefined;
    const isActive = isActiveDefined ? updates.isActive : party.is_active;

    const oldOpening = toMoneyString(party.opening_balance);
    const newOpening =
      updates.openingBalance !== undefined ? toMoneyString(updates.openingBalance) : oldOpening;
    const openingDelta = moneySubtract(newOpening, oldOpening);

    const auditChanges = this.buildPartyAuditChanges(party, updates, oldOpening, newOpening);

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
          contact_person_name: updates.contactPersonName ?? party.contact_person_name,
          contact_person_mobile: updates.contactPersonMobile ?? party.contact_person_mobile,
          ...(isActiveDefined ? { is_active: isActive } : {}),
          updated_by: userId,
          updated_ip: opts?.updatedIp ?? undefined,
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

    if (Object.keys(auditChanges).length > 0) {
      const action =
        Object.keys(auditChanges).length === 1 && "isActive" in auditChanges
          ? auditChanges.isActive === false
            ? "DEACTIVATE"
            : "ACTIVATE"
          : "UPDATE";

      await auditService.logAction(
        businessId,
        userId,
        action,
        "PARTY",
        partyId,
        auditChanges,
        actorRole
      );
    }

    return updated;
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

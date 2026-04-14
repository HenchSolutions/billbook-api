import type { InferInsertModel } from "drizzle-orm";
import { z } from "zod";
import { ApiError, ErrorCode } from "../../constants/index.js";
import { partyConsignees } from "../../db/schema/index.js";
import { assertBusinessValidityForDocuments } from "../../utils/business-validity.js";
import {
  moneyCompare,
  moneyIsZero,
  moneyNegate,
  moneySubtract,
  toMoneyString,
  moneyIsNegative,
} from "../../utils/money.js";
import { PartyConsigneeSchema, PartySchema } from "../../utils/validation/index.js";
import { auditService } from "../audit/service.js";
import { businessRepository } from "../business/repository.js";
import { receiptService } from "../receipt/service.js";
import { partyLedgerService } from "./ledger.service.js";
import { partyConsigneeRepository } from "./party-consignee.repository.js";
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
    const business = await businessRepository.findById(businessId);
    if (!business) throw new ApiError(404, "Business not found", { code: ErrorCode.NOT_FOUND });
    assertBusinessValidityForDocuments(business);

    let openingReceiptAudit: { id: number; receiptNumber: string; totalAmount: string } | undefined;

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
      const isCustomerCreditOpening = created.type === "CUSTOMER" && moneyIsNegative(opening);

      if (isCustomerCreditOpening) {
        const advanceAmount = toMoneyString(moneyNegate(opening));
        await partyLedgerService.appendEntry(
          {
            businessId,
            partyId: created.id,
            entryType: "OPENING_BALANCE",
            referenceType: "PARTY",
            referenceId: created.id,
            debitAmount: null,
            creditAmount: advanceAmount,
            createdAt: created.created_at,
          },
          tx
        );
        const receivedAt = created.created_at ?? new Date();
        const meta = await receiptService.resolveNewReceiptMetadata(businessId, receivedAt);
        const rec = await receiptService.insertReceiptRowInTx(
          tx,
          businessId,
          created.id,
          userId,
          { ...meta, receivedAt },
          {
            totalAmount: advanceAmount,
            paymentMethod: "OPENING_BALANCE",
            notes:
              "Customer opening advance (credit opening balance). Unallocated — allocate to sale invoices as needed.",
          }
        );
        openingReceiptAudit = {
          id: rec.id,
          receiptNumber: rec.receipt_number,
          totalAmount: advanceAmount,
        };
      } else {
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
      }

      return created;
    });

    if (openingReceiptAudit) {
      await auditService.logAction(
        businessId,
        userId,
        "CREATE",
        "RECEIPT",
        openingReceiptAudit.id,
        {
          receiptNumber: openingReceiptAudit.receiptNumber,
          partyId: party.id,
          totalAmount: openingReceiptAudit.totalAmount,
          allocated: "0.00",
          source: "CUSTOMER_OPENING_ADVANCE",
        },
        actorRole
      );
    }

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

  async listPartyConsignees(partyId: number, businessId: number) {
    await this.getParty(partyId, businessId);
    return partyConsigneeRepository.listByPartyId(partyId);
  }

  async createPartyConsignee(
    partyId: number,
    businessId: number,
    data: z.infer<typeof PartyConsigneeSchema>
  ) {
    await this.getParty(partyId, businessId);
    const existingCount = await partyConsigneeRepository.countByPartyId(partyId);
    const makeDefault = data.isDefault === true || existingCount === 0;

    return partyConsigneeRepository.transaction(async (tx) => {
      if (makeDefault) {
        await partyConsigneeRepository.clearDefaultForParty(partyId, tx);
      }
      return partyConsigneeRepository.create(
        {
          party_id: partyId,
          label: data.label ?? null,
          consignee_name: data.consigneeName,
          phone: data.phone ?? null,
          email: data.email ?? null,
          address: data.address,
          city: data.city ?? null,
          state: data.state ?? null,
          postal_code: data.postalCode ?? null,
          is_default: makeDefault,
          sort_order: data.sortOrder ?? 0,
          updated_at: new Date(),
        },
        tx
      );
    });
  }

  async updatePartyConsignee(
    partyId: number,
    consigneeId: number,
    businessId: number,
    updates: Partial<z.infer<typeof PartyConsigneeSchema>>
  ) {
    await this.getParty(partyId, businessId);
    const existing = await partyConsigneeRepository.getByIdAndPartyId(consigneeId, partyId);
    if (!existing) throw new ApiError(404, "Consignee not found", { code: ErrorCode.NOT_FOUND });

    return partyConsigneeRepository.transaction(async (tx) => {
      if (updates.isDefault === true) {
        await partyConsigneeRepository.clearDefaultForParty(partyId, tx);
      }

      const patch: Partial<InferInsertModel<typeof partyConsignees>> = {
        updated_at: new Date(),
      };
      if (updates.label !== undefined) patch.label = updates.label;
      if (updates.consigneeName !== undefined) patch.consignee_name = updates.consigneeName;
      if (updates.phone !== undefined) patch.phone = updates.phone;
      if (updates.email !== undefined) patch.email = updates.email;
      if (updates.address !== undefined) patch.address = updates.address;
      if (updates.city !== undefined) patch.city = updates.city;
      if (updates.state !== undefined) patch.state = updates.state;
      if (updates.postalCode !== undefined) patch.postal_code = updates.postalCode;
      if (updates.sortOrder !== undefined) patch.sort_order = updates.sortOrder;
      if (updates.isDefault !== undefined) patch.is_default = updates.isDefault;

      const saved = await partyConsigneeRepository.update(consigneeId, patch, tx);
      if (!saved) throw new ApiError(404, "Consignee not found", { code: ErrorCode.NOT_FOUND });
      return saved;
    });
  }

  async deletePartyConsignee(partyId: number, consigneeId: number, businessId: number) {
    await this.getParty(partyId, businessId);
    const existing = await partyConsigneeRepository.getByIdAndPartyId(consigneeId, partyId);
    if (!existing) throw new ApiError(404, "Consignee not found", { code: ErrorCode.NOT_FOUND });
    await partyConsigneeRepository.delete(consigneeId);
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

    let openingReceiptAudit: { id: number; receiptNumber: string; totalAmount: string } | undefined;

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

      if (updates.openingBalance !== undefined && !moneyIsZero(openingDelta)) {
        const effectiveType = updates.type ?? party.type;
        const useReceiptForCustomerCreditAdvance =
          effectiveType === "CUSTOMER" && moneyCompare(openingDelta, "0.00") < 0;

        if (useReceiptForCustomerCreditAdvance) {
          const advanceAmount = toMoneyString(moneyNegate(openingDelta));
          await partyLedgerService.appendEntry(
            {
              businessId,
              partyId,
              entryType: "OPENING_BALANCE",
              referenceType: "PARTY_OPENING_ADJUSTMENT",
              referenceId: partyId,
              debitAmount: null,
              creditAmount: advanceAmount,
              createdAt: new Date(),
            },
            tx
          );
          const receivedAt = new Date();
          const meta = await receiptService.resolveNewReceiptMetadata(businessId, receivedAt);
          const rec = await receiptService.insertReceiptRowInTx(
            tx,
            businessId,
            partyId,
            userId,
            { ...meta, receivedAt },
            {
              totalAmount: advanceAmount,
              paymentMethod: "OPENING_BALANCE",
              notes:
                "Opening balance adjustment (additional customer credit / advance). Unallocated — allocate to sale invoices as needed.",
            }
          );
          openingReceiptAudit = {
            id: rec.id,
            receiptNumber: rec.receipt_number,
            totalAmount: advanceAmount,
          };
        } else {
          const debit = moneyCompare(openingDelta, "0.00") > 0 ? toMoneyString(openingDelta) : null;
          const credit =
            moneyCompare(openingDelta, "0.00") < 0
              ? toMoneyString(moneyNegate(openingDelta))
              : null;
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
      }

      return saved;
    });
    if (!updated) throw new ApiError(404, "Party not found", { code: ErrorCode.NOT_FOUND });

    if (openingReceiptAudit) {
      await auditService.logAction(
        businessId,
        userId,
        "CREATE",
        "RECEIPT",
        openingReceiptAudit.id,
        {
          receiptNumber: openingReceiptAudit.receiptNumber,
          partyId,
          totalAmount: openingReceiptAudit.totalAmount,
          allocated: "0.00",
          source: "CUSTOMER_OPENING_ADVANCE_ADJUSTMENT",
        },
        actorRole
      );
    }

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
    await this.getParty(partyId, businessId);
    return receiptService.createReceipt(
      businessId,
      partyId,
      userId,
      {
        totalAmount: amount,
        paymentMethod,
        referenceNumber,
        notes,
      },
      actorRole
    );
  }
}

export const partyService = new PartyService();

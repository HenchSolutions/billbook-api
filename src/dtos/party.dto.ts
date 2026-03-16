import { InferSelectModel } from "drizzle-orm";
import { parties } from "../db/schema/index.js";

// Party Response DTOs

type PartyRow = InferSelectModel<typeof parties>;

export interface PartyResponseDto {
  id: number;
  businessId: number;
  partyCode: string;
  name: string;
  type: string;
  gstin: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  openingBalance: string | null;
  contactPersonName: string | null;
  contactPersonMobile: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface PartyListResponseDto {
  parties: PartyResponseDto[];
  count: number;
}

// Mapper functions

export function toPartyResponseDto(party: PartyRow): PartyResponseDto {
  return {
    id: party.id,
    businessId: party.business_id,
    partyCode: party.party_code,
    name: party.name,
    type: party.type,
    gstin: party.gstin,
    email: party.email,
    phone: party.phone,
    address: party.address,
    city: party.city,
    state: party.state,
    postalCode: party.postal_code,
    openingBalance: party.opening_balance,
    contactPersonName: party.contact_person_name,
    contactPersonMobile: party.contact_person_mobile,
    isActive: party.is_active,
    createdAt: party.created_at,
    updatedAt: party.updated_at,
  };
}

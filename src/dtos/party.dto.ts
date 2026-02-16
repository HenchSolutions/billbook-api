import { InferSelectModel } from "drizzle-orm";
import { parties } from "../db/schema/index.js";

// Party Response DTOs

type PartyRow = InferSelectModel<typeof parties>;

export interface PartyResponseDto {
  id: number;
  businessId: number;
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
  deletedAt: Date | null;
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
    deletedAt: party.deleted_at,
    createdAt: party.created_at,
    updatedAt: party.updated_at,
  };
}

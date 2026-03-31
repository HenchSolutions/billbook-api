import { InferSelectModel } from "drizzle-orm";
import { parties, partyConsignees } from "../db/schema/index.js";

// Party Response DTOs

type PartyRow = InferSelectModel<typeof parties>;
type PartyConsigneeRow = InferSelectModel<typeof partyConsignees>;

export interface PartyConsigneeResponseDto {
  id: number;
  partyId: number;
  label: string | null;
  consigneeName: string;
  phone: string | null;
  email: string | null;
  address: string;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  isDefault: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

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
  consignees: PartyConsigneeResponseDto[];
}

export interface PartyListResponseDto {
  parties: PartyResponseDto[];
  count: number;
}

// Mapper functions

export function toPartyConsigneeResponseDto(row: PartyConsigneeRow): PartyConsigneeResponseDto {
  return {
    id: row.id,
    partyId: row.party_id,
    label: row.label,
    consigneeName: row.consignee_name,
    phone: row.phone,
    email: row.email,
    address: row.address,
    city: row.city,
    state: row.state,
    postalCode: row.postal_code,
    isDefault: row.is_default,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toPartyResponseDto(
  party: PartyRow,
  consignees?: PartyConsigneeRow[]
): PartyResponseDto {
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
    consignees: (consignees ?? []).map(toPartyConsigneeResponseDto),
  };
}

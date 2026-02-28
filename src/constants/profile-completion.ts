/**
 * Profile completion weights (percentages). Total = 100.
 * Used to compute business profile completion for feature gating and UX.
 */
export const PROFILE_COMPLETION_WEIGHTS = {
  registration: 50,
  address: 25,
  phone: 5,
  logo: 5,
  otherDetails: 15,
} as const;

/**
 * How the 15% "other details" slice is split. Sum = 15.
 * Each field contributes its weight when filled; otherDetails % = sum of completed parts.
 */
export const OTHER_DETAILS_WEIGHTS = {
  email: 5,
  signatureUrl: 5,
  taxId: 3, // gstin or pan
  businessClassification: 2, // business_type or industry_type or registration_type
} as const;

/** Minimum profile completion (0–100) required to create invoices. */
export const MIN_PROFILE_COMPLETION_FOR_INVOICE = 75;

/** Address section must be complete to create invoices (cannot reach 75% without it). */
export const ADDRESS_REQUIRED_FOR_INVOICE = true;

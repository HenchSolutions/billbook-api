/**
 * Profile completion weights (percentages). Total = 100.
 * Used to compute business profile completion for feature gating and UX.
 */
export const PROFILE_COMPLETION_WEIGHTS = {
  registration: 45,
  address: 20,
  phone: 5,
  logo: 5,
  bankDetails: 15,
  otherDetails: 10,
} as const;

/** How the 15% bank details slice is split. Sum = 15. */
export const BANK_DETAILS_WEIGHTS = {
  accountHolderName: 3,
  bankAccountNumber: 3,
  bankName: 2,
  branchName: 2,
  ifscCode: 3,
  bankCity: 1,
  bankState: 1,
} as const;

/**
/** How the 10% "other details" slice is split. Sum = 10.
 * Each field contributes its weight when filled; otherDetails % = sum of completed parts.
 */
export const OTHER_DETAILS_WEIGHTS = {
  email: 4,
  signatureUrl: 3,
  taxId: 2, // gstin or pan
  businessClassification: 1, // business_type or industry_type or registration_type
} as const;

/** Minimum profile completion (0–100) required to create invoices. */
export const MIN_PROFILE_COMPLETION_FOR_INVOICE = 75;

/** Address section must be complete to create invoices (cannot reach 75% without it). */
export const ADDRESS_REQUIRED_FOR_INVOICE = true;

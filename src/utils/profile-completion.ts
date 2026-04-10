import {
  PROFILE_COMPLETION_WEIGHTS,
  BANK_DETAILS_WEIGHTS,
  OTHER_DETAILS_WEIGHTS,
  MIN_PROFILE_COMPLETION_FOR_INVOICE,
  ADDRESS_REQUIRED_FOR_INVOICE,
} from "../constants/profile-completion.js";

/** Shape of business row fields needed for profile completion calculation. */
export interface BusinessProfileCompletionInput {
  name: string | null;
  country: string | null;
  phone: string | null;
  street: string | null;
  area: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  gstin: string | null;
  pan: string | null;
  business_type: string | null;
  industry_type: string | null;
  registration_type: string | null;
  logo_url: string | null;
  email: string | null;
  signature_url: string | null;
  extra_details: string | null;
  account_holder_name: string | null;
  bank_account_number: string | null;
  bank_name: string | null;
  branch_name: string | null;
  ifsc_code: string | null;
  bank_city: string | null;
  bank_state: string | null;
  transfer_modes: string[] | null;
}

/** How the 15% bank details slice is built. */
export interface BankDetailsBreakdown {
  accountHolderName: number;
  bankAccountNumber: number;
  bankName: number;
  branchName: number;
  ifscCode: number;
  bankCity: number;
  bankState: number;
}

/** How the 15% "other details" slice is built (each key = 0 or its weight when filled). */
export interface OtherDetailsBreakdown {
  email: number;
  signatureUrl: number;
  taxId: number;
  businessClassification: number;
}

export interface ProfileCompletionBreakdown {
  registration: { complete: boolean; percentage: number };
  address: { complete: boolean; percentage: number };
  phone: { complete: boolean; percentage: number };
  logo: { complete: boolean; percentage: number };
  bankDetails: {
    complete: boolean;
    percentage: number;
    breakdown: BankDetailsBreakdown;
  };
  otherDetails: {
    complete: boolean;
    percentage: number;
    /** Sub-breakdown: each field's contribution (0 or its weight). Sum = percentage. */
    breakdown: OtherDetailsBreakdown;
  };
}

export interface ProfileCompletionResult {
  percentage: number;
  breakdown: ProfileCompletionBreakdown;
  canCreateInvoice: boolean;
}

function filled(s: string | null | undefined): s is string {
  return typeof s === "string" && s.trim().length > 0;
}

/**
 * Compute profile completion from business row.
 * Weights: registration 50%, address 25%, phone 5%, logo 5%, other details 15%.
 * Registration = data filled at signup (business name + country). Rest is filled later in profile.
 */
export function getProfileCompletion(
  business: BusinessProfileCompletionInput
): ProfileCompletionResult {
  // Registration 50%: signup-time data only — business name and country (set when user signs up)
  const registrationComplete = filled(business.name) && filled(business.country);

  // Address 25%: street, city, state, pincode (area optional)
  const addressComplete =
    filled(business.street) &&
    filled(business.city) &&
    filled(business.state) &&
    filled(business.pincode);

  // Phone 5%
  const phoneComplete = filled(business.phone);

  // Logo 5%
  const logoComplete = filled(business.logo_url);

  // Bank details 15%
  const accountHolderNameFilled = filled(business.account_holder_name);
  const bankAccountNumberFilled = filled(business.bank_account_number);
  const bankNameFilled = filled(business.bank_name);
  const branchNameFilled = filled(business.branch_name);
  const ifscCodeFilled = filled(business.ifsc_code);
  const bankCityFilled = filled(business.bank_city);
  const bankStateFilled = filled(business.bank_state);

  const bankDetailsBreakdown: BankDetailsBreakdown = {
    accountHolderName: accountHolderNameFilled ? BANK_DETAILS_WEIGHTS.accountHolderName : 0,
    bankAccountNumber: bankAccountNumberFilled ? BANK_DETAILS_WEIGHTS.bankAccountNumber : 0,
    bankName: bankNameFilled ? BANK_DETAILS_WEIGHTS.bankName : 0,
    branchName: branchNameFilled ? BANK_DETAILS_WEIGHTS.branchName : 0,
    ifscCode: ifscCodeFilled ? BANK_DETAILS_WEIGHTS.ifscCode : 0,
    bankCity: bankCityFilled ? BANK_DETAILS_WEIGHTS.bankCity : 0,
    bankState: bankStateFilled ? BANK_DETAILS_WEIGHTS.bankState : 0,
  };
  const bankDetailsPercentage = Math.round(
    bankDetailsBreakdown.accountHolderName +
      bankDetailsBreakdown.bankAccountNumber +
      bankDetailsBreakdown.bankName +
      bankDetailsBreakdown.branchName +
      bankDetailsBreakdown.ifscCode +
      bankDetailsBreakdown.bankCity +
      bankDetailsBreakdown.bankState
  );
  const bankDetailsComplete = bankDetailsPercentage >= PROFILE_COMPLETION_WEIGHTS.bankDetails;

  // Other details 15%: split across email (5%), signature (5%), tax id (2.5%), classification (2.5%)
  const emailFilled = filled(business.email);
  const signatureFilled = filled(business.signature_url);
  const taxIdFilled = filled(business.gstin) || filled(business.pan);
  const classificationFilled =
    filled(business.business_type) ||
    filled(business.industry_type) ||
    filled(business.registration_type);

  const otherDetailsBreakdown: OtherDetailsBreakdown = {
    email: emailFilled ? OTHER_DETAILS_WEIGHTS.email : 0,
    signatureUrl: signatureFilled ? OTHER_DETAILS_WEIGHTS.signatureUrl : 0,
    taxId: taxIdFilled ? OTHER_DETAILS_WEIGHTS.taxId : 0,
    businessClassification: classificationFilled ? OTHER_DETAILS_WEIGHTS.businessClassification : 0,
  };
  const otherDetailsPercentage = Math.round(
    otherDetailsBreakdown.email +
      otherDetailsBreakdown.signatureUrl +
      otherDetailsBreakdown.taxId +
      otherDetailsBreakdown.businessClassification
  );
  const otherDetailsComplete = otherDetailsPercentage >= PROFILE_COMPLETION_WEIGHTS.otherDetails;

  const breakdown: ProfileCompletionBreakdown = {
    registration: {
      complete: registrationComplete,
      percentage: registrationComplete ? PROFILE_COMPLETION_WEIGHTS.registration : 0,
    },
    address: {
      complete: addressComplete,
      percentage: addressComplete ? PROFILE_COMPLETION_WEIGHTS.address : 0,
    },
    phone: {
      complete: phoneComplete,
      percentage: phoneComplete ? PROFILE_COMPLETION_WEIGHTS.phone : 0,
    },
    logo: {
      complete: logoComplete,
      percentage: logoComplete ? PROFILE_COMPLETION_WEIGHTS.logo : 0,
    },
    bankDetails: {
      complete: bankDetailsComplete,
      percentage: bankDetailsPercentage,
      breakdown: bankDetailsBreakdown,
    },
    otherDetails: {
      complete: otherDetailsComplete,
      percentage: otherDetailsPercentage,
      breakdown: otherDetailsBreakdown,
    },
  };

  const percentage = Math.round(
    breakdown.registration.percentage +
      breakdown.address.percentage +
      breakdown.phone.percentage +
      breakdown.logo.percentage +
      breakdown.bankDetails.percentage +
      breakdown.otherDetails.percentage
  );

  // Invoice creation requires 75% overall, address, and bank details.
  const canCreateInvoice =
    percentage >= MIN_PROFILE_COMPLETION_FOR_INVOICE &&
    (!ADDRESS_REQUIRED_FOR_INVOICE || addressComplete) &&
    bankDetailsComplete;

  return { percentage, breakdown, canCreateInvoice };
}

/** Check if profile is complete enough for invoice creation (>= 75%). */
export function canCreateInvoice(percentage: number): boolean {
  return percentage >= MIN_PROFILE_COMPLETION_FOR_INVOICE;
}

export { MIN_PROFILE_COMPLETION_FOR_INVOICE };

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
  transfer_modes: string[] | null;
  /** True when at least one saved row in `business_bank_accounts` satisfies required bank fields. */
  bankDetailsSatisfiedBySavedAccounts?: boolean;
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

export function getProfileCompletion(
  business: BusinessProfileCompletionInput
): ProfileCompletionResult {
  const registrationComplete = filled(business.name) && filled(business.country);

  const addressComplete =
    filled(business.street) &&
    filled(business.city) &&
    filled(business.state) &&
    filled(business.pincode);

  const phoneComplete = filled(business.phone);

  const logoComplete = filled(business.logo_url);

  const savedBankSlice = Boolean(business.bankDetailsSatisfiedBySavedAccounts);
  const bankDetailsBreakdown: BankDetailsBreakdown = savedBankSlice
    ? {
        accountHolderName: BANK_DETAILS_WEIGHTS.accountHolderName,
        bankAccountNumber: BANK_DETAILS_WEIGHTS.bankAccountNumber,
        bankName: BANK_DETAILS_WEIGHTS.bankName,
        branchName: BANK_DETAILS_WEIGHTS.branchName,
        ifscCode: BANK_DETAILS_WEIGHTS.ifscCode,
        bankCity: BANK_DETAILS_WEIGHTS.bankCity,
        bankState: BANK_DETAILS_WEIGHTS.bankState,
      }
    : {
        accountHolderName: 0,
        bankAccountNumber: 0,
        bankName: 0,
        branchName: 0,
        ifscCode: 0,
        bankCity: 0,
        bankState: 0,
      };
  const bankDetailsPercentage = savedBankSlice ? PROFILE_COMPLETION_WEIGHTS.bankDetails : 0;
  const bankDetailsComplete = savedBankSlice;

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

  const canCreateInvoice =
    meetsInvoiceCompletionThreshold(percentage) &&
    (!ADDRESS_REQUIRED_FOR_INVOICE || addressComplete) &&
    bankDetailsComplete;

  return { percentage, breakdown, canCreateInvoice };
}

function meetsInvoiceCompletionThreshold(percentage: number): boolean {
  return percentage >= MIN_PROFILE_COMPLETION_FOR_INVOICE;
}

export { MIN_PROFILE_COMPLETION_FOR_INVOICE };

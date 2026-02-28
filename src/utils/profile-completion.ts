import {
  PROFILE_COMPLETION_WEIGHTS,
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
      breakdown.otherDetails.percentage
  );

  // Invoice creation requires 75% overall AND address must be complete (not 75% from other sections only)
  const canCreateInvoice =
    percentage >= MIN_PROFILE_COMPLETION_FOR_INVOICE &&
    (!ADDRESS_REQUIRED_FOR_INVOICE || addressComplete);

  return { percentage, breakdown, canCreateInvoice };
}

/** Check if profile is complete enough for invoice creation (>= 75%). */
export function canCreateInvoice(percentage: number): boolean {
  return percentage >= MIN_PROFILE_COMPLETION_FOR_INVOICE;
}

export { MIN_PROFILE_COMPLETION_FOR_INVOICE };

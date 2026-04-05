import { ADMIN_ORGANIZATION_CODE } from "../constants/admin.js";
import { ApiError, ErrorCode } from "../constants/index.js";

type BusinessRow = {
  validity_end: Date | null;
  organization_code: string;
};

const TRIAL_EXPIRED_MESSAGE =
  "Your access period has ended. Contact support or your administrator to extend validity before creating invoices, receipts, and related documents.";

/**
 * Blocks creation of invoices, receipts, outbound payments, and credit notes when
 * `validity_end` is in the past. Null `validity_end` means no trial cap (legacy or admin org).
 */
export function assertBusinessValidityForDocuments(business: BusinessRow): void {
  if (business.organization_code === ADMIN_ORGANIZATION_CODE) {
    return;
  }
  if (business.validity_end == null) {
    return;
  }
  if (new Date() > business.validity_end) {
    throw new ApiError(403, TRIAL_EXPIRED_MESSAGE, {
      code: ErrorCode.TRIAL_EXPIRED,
    });
  }
}

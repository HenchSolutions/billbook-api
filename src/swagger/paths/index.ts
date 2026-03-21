import { swaggerPathsAlerts } from "./alerts.js";
import { swaggerPathsAudit } from "./audit.js";
import { swaggerPathsAuth } from "./auth.js";
import { swaggerPathsBusiness } from "./business.js";
import { swaggerPathsCreditNotes } from "./credit-notes.js";
import { swaggerPathsHealth } from "./health.js";
import { swaggerPathsInvoicesExtra } from "./invoices-extra.js";
import { swaggerPathsInvoices } from "./invoices.js";
import { swaggerPathsItems } from "./items.js";
import { swaggerPathsParties } from "./parties.js";
import { swaggerPathsPayments } from "./payments.js";
import { swaggerPathsReceipts } from "./receipts.js";
import { swaggerPathsReports } from "./reports.js";
import { swaggerPathsSubscriptions } from "./subscriptions.js";
import { swaggerPathsTax } from "./tax.js";

export const swaggerPaths = {
  ...swaggerPathsHealth,
  ...swaggerPathsAuth,
  ...swaggerPathsBusiness,
  ...swaggerPathsItems,
  ...swaggerPathsParties,
  ...swaggerPathsInvoices,
  ...swaggerPathsReceipts,
  ...swaggerPathsPayments,
  ...swaggerPathsInvoicesExtra,
  ...swaggerPathsTax,
  ...swaggerPathsReports,
  ...swaggerPathsSubscriptions,
  ...swaggerPathsCreditNotes,
  ...swaggerPathsAlerts,
  ...swaggerPathsAudit,
} as const;

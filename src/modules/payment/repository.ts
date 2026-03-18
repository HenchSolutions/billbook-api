import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { payments } from "../../db/schema/index.js";
import {
  formatNextSequencedNumber,
  normalizeDocumentPrefix,
} from "../../utils/sequenced-document-number.js";

export async function getNextOutboundPaymentNumber(
  businessId: number,
  financialYear: string,
  opts?: { prefix?: string; sequenceStart?: number }
): Promise<string> {
  const result = await db
    .select({
      maxNumber: sql`CAST(SUBSTRING(${payments.payment_number}, '[0-9]+$') AS INTEGER)`,
    })
    .from(payments)
    .where(
      and(
        eq(payments.business_id, businessId),
        eq(payments.financial_year, financialYear),
        isNotNull(payments.payment_number)
      )
    )
    .orderBy(desc(payments.id))
    .limit(1);

  const prefix = normalizeDocumentPrefix(opts?.prefix, "PAY");
  const sequenceStart = Math.max(1, Number(opts?.sequenceStart ?? 1) || 1);
  const maxNumber = result[0]?.maxNumber as number | null | undefined;
  return formatNextSequencedNumber(prefix, maxNumber, sequenceStart);
}

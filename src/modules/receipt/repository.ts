import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "../../db/client.js";
import { receipts } from "../../db/schema/index.js";
import { BaseRepository } from "../../utils/base-repository.js";
import {
  formatNextSequencedNumber,
  normalizeDocumentPrefix,
} from "../../utils/sequenced-document-number.js";

export class ReceiptRepository extends BaseRepository<typeof receipts> {
  constructor() {
    super(db, receipts, receipts.id);
  }

  /** Next receipt number per (business, FY), e.g. REC-000001. */
  async getNextReceiptNumber(
    businessId: number,
    financialYear: string,
    opts?: { prefix?: string; sequenceStart?: number }
  ): Promise<string> {
    const result = await db
      .select({
        maxNumber: sql`CAST(SUBSTRING(${receipts.receipt_number}, '[0-9]+$') AS INTEGER)`,
      })
      .from(receipts)
      .where(and(eq(receipts.business_id, businessId), eq(receipts.financial_year, financialYear)))
      .orderBy(desc(receipts.id))
      .limit(1);

    const prefix = normalizeDocumentPrefix(opts?.prefix, "REC");
    const sequenceStart = Math.max(1, Number(opts?.sequenceStart ?? 1) || 1);
    const maxNumber = result[0]?.maxNumber as number | null | undefined;
    return formatNextSequencedNumber(prefix, maxNumber, sequenceStart);
  }
}

export const receiptRepository = new ReceiptRepository();

import { findPgDriverError } from "./map-db-error.js";

const DOCUMENT_NUMBER_CONSTRAINT =
  /^uq_(invoices|receipts|payments|credit_notes|parties)_.*(number|party_code)$/;
const MAX_ATTEMPTS = 20;

/**
 * Two people saving at the same moment can be given the same next number; the database lets only one
 * through. Run the other save again so it takes the following number.
 * `save` must do all its writes in one transaction.
 */
export async function retryOnNumberClash<T>(save: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await save();
    } catch (error) {
      const pg = findPgDriverError(error);
      const isClash =
        pg?.code === "23505" && DOCUMENT_NUMBER_CONSTRAINT.test(String(pg.constraint));
      if (!isClash || attempt === MAX_ATTEMPTS) throw error;
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 20 * attempt));
    }
  }
}

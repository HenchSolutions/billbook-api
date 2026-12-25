import { ErrorCode } from "../constants/errors.js";

/** Shape of `pg` driver errors (and compatible). */
export type PgDriverError = {
  code: string;
  constraint?: string;
  detail?: string;
  column?: string;
  table?: string;
};

/**
 * Walk Error.cause chain (DrizzleQueryError → pg DatabaseError).
 */
export function findPgDriverError(err: unknown): PgDriverError | undefined {
  let cur: unknown = err;
  for (let depth = 0; depth < 8 && cur != null; depth++) {
    if (typeof cur === "object" && cur !== null) {
      const o = cur as Record<string, unknown>;
      if (typeof o.code === "string" && /^[0-9A-Z]{5}$/.test(o.code)) {
        return cur as PgDriverError;
      }
    }
    if (cur instanceof Error && cur.cause !== undefined) {
      cur = cur.cause;
      continue;
    }
    break;
  }
  return undefined;
}

const CONSTRAINT_MESSAGES: Record<string, { message: string; status: number; code?: ErrorCode }> = {
  uq_items_business_item_code: {
    message: "An item with this code already exists. Refresh the list or use a different business.",
    status: 409,
    code: ErrorCode.CONFLICT,
  },
  uq_items_business_name_ci: {
    message: "An item with this name already exists.",
    status: 409,
    code: ErrorCode.CONFLICT,
  },
  items_category_id_categories_id_fk: {
    message: "Invalid category. Pick a category from your list or clear the category field.",
    status: 400,
    code: ErrorCode.BAD_REQUEST,
  },
  items_business_id_businesses_id_fk: {
    message: "Invalid business reference.",
    status: 400,
    code: ErrorCode.BAD_REQUEST,
  },
  items_created_by_users_id_fk: {
    message: "Your user account could not be linked to this record. Try signing in again.",
    status: 400,
    code: ErrorCode.BAD_REQUEST,
  },
  items_updated_by_users_id_fk: {
    message: "Invalid user reference for update.",
    status: 400,
    code: ErrorCode.BAD_REQUEST,
  },
  uq_categories_business_name: {
    message: "A category with this name already exists.",
    status: 409,
    code: ErrorCode.CONFLICT,
  },
};

/**
 * Map Postgres errors to HTTP status + client-safe message.
 */
export function mapPgErrorToResponse(pg: PgDriverError): {
  status: number;
  message: string;
  code?: ErrorCode;
} {
  const c = pg.constraint;
  if (c && CONSTRAINT_MESSAGES[c]) {
    return CONSTRAINT_MESSAGES[c];
  }

  switch (pg.code) {
    case "23505": // unique_violation
      return {
        status: 409,
        message: "This record already exists (duplicate value).",
        code: ErrorCode.CONFLICT,
      };
    case "23503": // foreign_key_violation
      return {
        status: 400,
        message:
          "A related record was not found (e.g. wrong category or ID). Check your selections.",
        code: ErrorCode.BAD_REQUEST,
      };
    case "23502": // not_null_violation
      return {
        status: 400,
        message: "A required field is missing.",
        code: ErrorCode.BAD_REQUEST,
      };
    case "22P02": // invalid_text_representation
    case "22021": // character_not_in_repertoire, e.g. a zero byte
      return {
        status: 400,
        message: "Invalid data format sent to the server.",
        code: ErrorCode.BAD_REQUEST,
      };
    case "22001": // string_data_right_truncation
      return {
        status: 400,
        message: "One of the values is too long.",
        code: ErrorCode.BAD_REQUEST,
      };
    case "22003": // numeric_value_out_of_range
      return {
        status: 400,
        message: "One of the numbers is too large.",
        code: ErrorCode.BAD_REQUEST,
      };
    case "42P01": // undefined_table — usually bad SQL (e.g. missing JOIN)
      return {
        status: 500,
        message: "A server query error occurred. Please try again or contact support.",
      };
    default:
      return {
        status: 500,
        message: "Could not complete the database operation. Please try again.",
      };
  }
}

export function isDrizzleQueryFailure(err: unknown): boolean {
  return err instanceof Error && err.message.startsWith("Failed query:");
}

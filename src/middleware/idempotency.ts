import crypto from "crypto";
import { and, eq, lte, type SQL } from "drizzle-orm";
import { NextFunction, Request, Response } from "express";
import { db } from "../db/client.js";
import { idempotencyKeys } from "../db/schema/index.js";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;
/** If the server dies halfway, the key can be used again after this. */
const CLAIM_TTL_MS = 60 * 1000;
/** `response_status` of a request that has not been answered yet. */
const IN_PROGRESS = 0;

/** Require `Idempotency-Key` (e.g. for finalize) so retries cannot double-apply side effects. */
export function requireIdempotencyKey() {
  return (req: Request, _res: Response, next: NextFunction) => {
    const key = req.headers["idempotency-key"];
    if (!key || (typeof key === "string" && key.trim() === "")) {
      _res.status(400).json({
        success: false,
        error: "Idempotency-Key header is required for this operation",
        requestId: req.requestId,
      });
      return;
    }
    next();
  };
}

function hashBody(body: unknown): string {
  const serialized = JSON.stringify(body ?? {});
  return crypto.createHash("sha256").update(serialized).digest("hex");
}

async function waitForFirstResponse(thisKey: SQL | undefined) {
  for (let i = 0; ; i++) {
    const [record] = await db.select().from(idempotencyKeys).where(thisKey).limit(1);
    if (!record || record.response_status !== IN_PROGRESS || i === 40) return record;
    await new Promise((resolve) => setTimeout(resolve, 125));
  }
}

export function idempotencyGuard() {
  return async (req: Request, res: Response, next: NextFunction) => {
    const key = req.headers["idempotency-key"] as string | undefined;

    if (!key) {
      return next();
    }

    const businessId = req.businessId;
    if (!businessId) {
      return next();
    }

    const requestHash = hashBody(req.body);

    const endpoint = `${req.method} ${req.baseUrl}${req.path}`;
    const thisKey = and(
      eq(idempotencyKeys.business_id, businessId),
      eq(idempotencyKeys.idempotency_key, key)
    );

    try {
      // Claim the key before doing the work, so a double click can't run it twice at the same time.
      const claim = {
        endpoint,
        request_hash: requestHash,
        response_status: IN_PROGRESS,
        response_body: "",
        expires_at: new Date(Date.now() + CLAIM_TTL_MS),
      };
      const claimed = await db
        .insert(idempotencyKeys)
        .values({ business_id: businessId, idempotency_key: key, ...claim })
        .onConflictDoUpdate({
          target: [idempotencyKeys.business_id, idempotencyKeys.idempotency_key],
          set: claim,
          setWhere: lte(idempotencyKeys.expires_at, new Date()),
        })
        .returning({ id: idempotencyKeys.id });

      if (claimed.length === 0) {
        const record = await waitForFirstResponse(thisKey);
        if (record && record.request_hash !== requestHash) {
          res.status(422).json({
            success: false,
            error: "Idempotency-Key has already been used with a different request body",
            requestId: req.requestId,
          });
          return;
        }
        if (!record || record.response_status === IN_PROGRESS) {
          res.status(409).json({
            success: false,
            error: "This is still being saved. Wait a moment, then check the list.",
            requestId: req.requestId,
          });
          return;
        }
        res.status(record.response_status).json(JSON.parse(record.response_body));
        return;
      }

      const originalJson = res.json.bind(res);
      res.json = function (body: unknown) {
        const store =
          res.statusCode >= 500
            ? db.delete(idempotencyKeys).where(thisKey)
            : db
                .update(idempotencyKeys)
                .set({
                  response_status: res.statusCode,
                  response_body: JSON.stringify(body),
                  expires_at: new Date(Date.now() + IDEMPOTENCY_TTL_MS),
                })
                .where(thisKey);
        void store
          .execute()
          .catch((err: unknown) => {
            console.error("Failed to store idempotency key:", err);
          })
          .then(() => originalJson(body));
        return res;
      } as typeof res.json;

      next();
    } catch (err) {
      next(err);
    }
  };
}

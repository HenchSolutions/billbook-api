import crypto from "crypto";
import { eq, and, gt } from "drizzle-orm";
import { NextFunction, Request, Response } from "express";
import { db } from "../db/client.js";
import { idempotencyKeys } from "../db/schema/index.js";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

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

    try {
      const existing = await db
        .select()
        .from(idempotencyKeys)
        .where(
          and(
            eq(idempotencyKeys.business_id, businessId),
            eq(idempotencyKeys.idempotency_key, key),
            gt(idempotencyKeys.expires_at, new Date())
          )
        )
        .limit(1);

      if (existing.length > 0) {
        const record = existing[0];

        if (record.request_hash !== requestHash) {
          res.status(422).json({
            success: false,
            error: "Idempotency-Key has already been used with a different request body",
            requestId: req.requestId,
          });
          return;
        }

        let body: unknown;
        try {
          body = JSON.parse(record.response_body);
        } catch {
          console.error(
            "Idempotency replay: corrupt stored response, proceeding with fresh request"
          );
          return next();
        }
        res.status(record.response_status).json(body);
        return;
      }

      const originalJson = res.json.bind(res);
      res.json = function (body: unknown) {
        const expiresAt = new Date(Date.now() + IDEMPOTENCY_TTL_MS);
        db.insert(idempotencyKeys)
          .values({
            business_id: businessId,
            idempotency_key: key,
            endpoint: `${req.method} ${req.baseUrl}${req.path}`,
            request_hash: requestHash,
            response_status: res.statusCode,
            response_body: JSON.stringify(body),
            expires_at: expiresAt,
          })
          .execute()
          .catch((err: unknown) => {
            console.error("Failed to store idempotency key:", err);
          });

        return originalJson(body);
      } as typeof res.json;

      next();
    } catch (err) {
      console.error("Idempotency guard error:", err);
      next();
    }
  };
}

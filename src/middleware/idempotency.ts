/**
 * Idempotency middleware — prevents duplicate write operations.
 *
 * When a request includes an `Idempotency-Key` header, this middleware:
 * 1. Checks if the key was already used for this business
 * 2. If yes, replays the original response (status + body)
 * 3. If no, lets the request proceed and captures the response
 *
 * Keys are scoped per business to prevent cross-tenant collision.
 * A SHA-256 hash of the request body is stored to detect payload mismatches
 * on retries — returning 422 if the body differs from the original.
 *
 * Keys expire after 24 hours to prevent unbounded table growth.
 * No new infrastructure (Redis, queues) is required — uses the existing
 * Postgres database.
 */
import crypto from "crypto";
import { eq, and, gt } from "drizzle-orm";
import { NextFunction, Request, Response } from "express";
import { db } from "../db/client.js";
import { idempotencyKeys } from "../db/schema/index.js";

const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Middleware that REQUIRES the Idempotency-Key header.
 * WHY: Finalization is a non-reversible state change (status + stock deduction).
 * Requiring an idempotency key protects against accidental duplicate requests
 * that could double-deduct stock.
 */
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

    // No idempotency key — proceed normally
    if (!key) {
      return next();
    }

    const businessId = req.businessId;
    if (!businessId) {
      // Can't scope idempotency without a business — skip guard
      return next();
    }

    const requestHash = hashBody(req.body);

    try {
      // Check for existing key (non-expired)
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

        // Verify the request body matches the original to prevent
        // accidental reuse of a key with different payloads
        if (record.request_hash !== requestHash) {
          res.status(422).json({
            success: false,
            error: "Idempotency-Key has already been used with a different request body",
            requestId: req.requestId,
          });
          return;
        }

        // Replay the original response exactly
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

      // Intercept the response to capture it for future replays
      const originalJson = res.json.bind(res);
      res.json = function (body: unknown) {
        // Store the response asynchronously — don't block the response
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
            // Log but don't fail — the primary operation already succeeded.
            // Duplicate key constraint can fire if two identical requests race;
            // the second one simply won't be cached (acceptable trade-off).
            console.error("Failed to store idempotency key:", err);
          });

        return originalJson(body);
      } as typeof res.json;

      next();
    } catch (err) {
      // Idempotency guard failure should not block the primary operation
      console.error("Idempotency guard error:", err);
      next();
    }
  };
}

-- The day a payment was made; it can be earlier than the day it was typed in.
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "paid_at" timestamp DEFAULT now() NOT NULL;
UPDATE "payments" SET "paid_at" = "created_at";

ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp;
ALTER TABLE "receipts" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp;

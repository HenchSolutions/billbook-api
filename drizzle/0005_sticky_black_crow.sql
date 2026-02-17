DO $$ BEGIN
  CREATE TYPE "public"."invoice_communication_action" AS ENUM('SENT', 'REMINDER');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."invoice_communication_channel" AS ENUM('EMAIL', 'WHATSAPP', 'SMS', 'MANUAL');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  CREATE TYPE "public"."party_ledger_entry_type" AS ENUM('OPENING_BALANCE', 'INVOICE', 'PAYMENT', 'CREDIT_NOTE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "business_settings" (
	"business_id" integer PRIMARY KEY NOT NULL,
	"default_due_days" integer,
	"invoice_prefix" varchar(20),
	"invoice_sequence_start" integer,
	"financial_year_start_month" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "invoice_communications" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"channel" "invoice_communication_channel" NOT NULL,
	"action" "invoice_communication_action" NOT NULL,
	"metadata" jsonb,
	"action_date" date DEFAULT now() NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_invoice_communications_per_day" UNIQUE("business_id","invoice_id","action","action_date")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "party_ledger_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"party_id" integer NOT NULL,
	"entry_type" "party_ledger_entry_type" NOT NULL,
	"reference_id" integer,
	"reference_type" varchar(50),
	"debit_amount" numeric(15, 2),
	"credit_amount" numeric(15, 2),
	"running_balance" numeric(15, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "invoice_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "business_id" integer;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN IF NOT EXISTS "party_id" integer;--> statement-breakpoint

-- Backfill new columns for existing rows.
-- Assumption: legacy payments were always invoice-linked.
UPDATE "payments" p
SET
  "business_id" = i."business_id",
  "party_id" = i."party_id"
FROM "invoices" i
WHERE p."invoice_id" IS NOT NULL
  AND p."invoice_id" = i."id"
  AND (p."business_id" IS NULL OR p."party_id" IS NULL);
--> statement-breakpoint

-- Enforce NOT NULL after backfill.
ALTER TABLE "payments" ALTER COLUMN "business_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "party_id" SET NOT NULL;--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "invoice_communications" ADD CONSTRAINT "invoice_communications_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "invoice_communications" ADD CONSTRAINT "invoice_communications_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "party_ledger_entries" ADD CONSTRAINT "party_ledger_entries_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "party_ledger_entries" ADD CONSTRAINT "party_ledger_entries_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_business_settings_business_id" ON "business_settings" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_invoice_communications_invoice_id" ON "invoice_communications" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_invoice_communications_business_id" ON "invoice_communications" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_party_ledger_entries_business_party" ON "party_ledger_entries" USING btree ("business_id","party_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_party_ledger_entries_created_at" ON "party_ledger_entries" USING btree ("created_at");--> statement-breakpoint

DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "payments" ADD CONSTRAINT "payments_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE restrict ON UPDATE no action;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint

CREATE INDEX IF NOT EXISTS "idx_payments_business_id" ON "payments" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_payments_party_id" ON "payments" USING btree ("party_id");
CREATE TABLE IF NOT EXISTS "business_bank_accounts" (
  "id" serial PRIMARY KEY NOT NULL,
  "business_id" integer NOT NULL REFERENCES "businesses"("id") ON DELETE CASCADE,
  "label" varchar(100),
  "account_holder_name" varchar(200) NOT NULL,
  "bank_account_number" varchar(34) NOT NULL,
  "bank_name" varchar(200),
  "branch_name" varchar(200),
  "ifsc_code" varchar(11),
  "bank_city" varchar(100),
  "bank_state" varchar(100),
  "is_default" boolean DEFAULT false NOT NULL,
  "display_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL,
  "updated_at" timestamp DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_business_bank_accounts_business_id" ON "business_bank_accounts" ("business_id");

ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "business_bank_account_id" integer REFERENCES "business_bank_accounts"("id") ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS "idx_invoices_business_bank_account_id" ON "invoices" ("business_bank_account_id");

CREATE TABLE IF NOT EXISTS "party_consignees" (
	"id" serial PRIMARY KEY NOT NULL,
	"party_id" integer NOT NULL,
	"label" varchar(100),
	"consignee_name" varchar(255) NOT NULL,
	"phone" varchar(20),
	"email" varchar(255),
	"address" text NOT NULL,
	"city" varchar(100),
	"state" varchar(100),
	"postal_code" varchar(10),
	"is_default" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "party_consignee_id" integer;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "consignee_name" varchar(255);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "consignee_phone" varchar(20);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "consignee_email" varchar(255);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "consignee_address" text;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "consignee_city" varchar(100);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "consignee_state" varchar(100);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "consignee_postal_code" varchar(10);--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "party_consignees" ADD CONSTRAINT "party_consignees_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_party_consignees_party_id" ON "party_consignees" USING btree ("party_id");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "invoices" ADD CONSTRAINT "invoices_party_consignee_id_party_consignees_id_fk" FOREIGN KEY ("party_consignee_id") REFERENCES "public"."party_consignees"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE "user_login_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"login_at" timestamp DEFAULT now() NOT NULL,
	"ip_address" varchar(50),
	"user_agent" varchar(500),
	"success" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD COLUMN "organization_code" varchar(6);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "updated_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "validity_end" timestamp;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "contact_person_name" varchar(255);--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "contact_person_mobile" varchar(20);--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "updated_by" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "updated_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "organization_code" varchar(6);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "party_code" varchar(50);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "debit_credit_indicator" varchar(1);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "updated_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "party_code" varchar(50);--> statement-breakpoint
-- Backfill party_code for existing rows (per-business sequence P-00001, P-00002, ...)
UPDATE "parties" p SET "party_code" = 'P-' || LPAD(
  (SELECT COUNT(*)::text FROM "parties" p2 WHERE p2.business_id = p.business_id AND p2.id <= p.id),
  5, '0'
) WHERE "party_code" IS NULL;--> statement-breakpoint
ALTER TABLE "parties" ALTER COLUMN "party_code" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "contact_person_name" varchar(255);--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "contact_person_mobile" varchar(20);--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "updated_by" integer;--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "parties" ADD COLUMN "updated_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "item_code" varchar(50);--> statement-breakpoint
-- Backfill item_code for existing rows (per-business sequence ITM-00001, ITM-00002, ...)
UPDATE "items" i SET "item_code" = 'ITM-' || LPAD(
  (SELECT COUNT(*)::text FROM "items" i2 WHERE i2.business_id = i.business_id AND i2.id <= i.id),
  5, '0'
) WHERE "item_code" IS NULL;--> statement-breakpoint
ALTER TABLE "items" ALTER COLUMN "item_code" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "updated_by" integer;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "updated_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "stock_entries" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "last_login_at" timestamp;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "updated_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "created_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "units" ADD COLUMN "updated_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "user_login_log" ADD CONSTRAINT "user_login_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_user_login_log_user_id" ON "user_login_log" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_login_log_login_at" ON "user_login_log" USING btree ("login_at");--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties" ADD CONSTRAINT "parties_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties" ADD CONSTRAINT "parties_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties" ADD CONSTRAINT "uq_parties_business_party_code" UNIQUE("business_id","party_code");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "uq_items_business_item_code" UNIQUE("business_id","item_code");
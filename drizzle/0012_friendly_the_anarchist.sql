CREATE TABLE "receipt_allocations" (
	"id" serial PRIMARY KEY NOT NULL,
	"receipt_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"amount" numeric(15, 2) NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_receipt_allocations_receipt_invoice" UNIQUE("receipt_id","invoice_id")
);
--> statement-breakpoint
CREATE TABLE "receipts" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"party_id" integer NOT NULL,
	"receipt_number" varchar(50) NOT NULL,
	"financial_year" varchar(9) NOT NULL,
	"total_amount" numeric(15, 2) NOT NULL,
	"payment_method" varchar(50) NOT NULL,
	"reference_number" varchar(100),
	"notes" text,
	"received_at" timestamp DEFAULT now() NOT NULL,
	"created_by" integer,
	"created_ip" varchar(50),
	"organization_code" varchar(6),
	"storage_path" varchar(255),
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_receipts_business_fy_receipt_number" UNIQUE("business_id","financial_year","receipt_number")
);
--> statement-breakpoint
ALTER TABLE "payments" ALTER COLUMN "party_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "receipt_prefix" varchar(20);--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "receipt_sequence_start" integer;--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "payment_prefix" varchar(20);--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "payment_sequence_start" integer;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "payment_category" varchar(40);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "payment_number" varchar(50);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "financial_year" varchar(9);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "payee_name" varchar(200);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "expense_category" varchar(80);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "storage_path" varchar(255);--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "created_by" integer;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "created_ip" varchar(50);--> statement-breakpoint
ALTER TABLE "receipt_allocations" ADD CONSTRAINT "receipt_allocations_receipt_id_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_allocations" ADD CONSTRAINT "receipt_allocations_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_receipt_allocations_receipt_id" ON "receipt_allocations" USING btree ("receipt_id");--> statement-breakpoint
CREATE INDEX "idx_receipt_allocations_invoice_id" ON "receipt_allocations" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_receipts_business_id" ON "receipts" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_receipts_party_id" ON "receipts" USING btree ("party_id");--> statement-breakpoint
CREATE INDEX "idx_receipts_received_at" ON "receipts" USING btree ("received_at");--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_payments_payment_category" ON "payments" USING btree ("payment_category");
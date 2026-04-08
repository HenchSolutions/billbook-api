CREATE TYPE "public"."invoice_communication_action" AS ENUM('SENT', 'REMINDER');--> statement-breakpoint
CREATE TYPE "public"."invoice_communication_channel" AS ENUM('EMAIL', 'WHATSAPP', 'SMS', 'MANUAL');--> statement-breakpoint
CREATE TYPE "public"."party_ledger_entry_type" AS ENUM('OPENING_BALANCE', 'INVOICE', 'PAYMENT', 'CREDIT_NOTE');--> statement-breakpoint
CREATE TABLE "alerts" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"item_id" integer,
	"type" varchar(50) NOT NULL,
	"message" text NOT NULL,
	"is_read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"organization_code" varchar(6),
	"user_id" integer,
	"actor_role" varchar(20),
	"action" varchar(50) NOT NULL,
	"resource_type" varchar(100) NOT NULL,
	"resource_id" integer,
	"changes" text,
	"ip_address" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"party_id" integer,
	"kind" varchar(50) NOT NULL,
	"amount" numeric(15, 2) NOT NULL,
	"reference_type" varchar(50),
	"reference_id" integer,
	"invoice_type" varchar(30),
	"invoice_number" varchar(50),
	"payment_category" varchar(40),
	"payment_method" varchar(50),
	"reference_number" varchar(100),
	"notes" text,
	"payee_name" varchar(200),
	"expense_category" varchar(80),
	"party_ledger_entry_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_users" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"role" varchar(20) DEFAULT 'STAFF' NOT NULL,
	"permissions" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_business_user" UNIQUE("business_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "businesses" (
	"id" serial PRIMARY KEY NOT NULL,
	"owner_id" integer NOT NULL,
	"name" varchar(255) NOT NULL,
	"organization_code" varchar(6) NOT NULL,
	"country" varchar(100) DEFAULT 'India',
	"phone" varchar(20),
	"business_type" varchar(50),
	"industry_type" varchar(100),
	"registration_type" varchar(50),
	"street" text,
	"area" varchar(200),
	"city" varchar(100),
	"state" varchar(100),
	"pincode" varchar(10),
	"gstin" varchar(15),
	"pan" varchar(10),
	"financial_year_start" integer DEFAULT 4 NOT NULL,
	"extra_details" text DEFAULT '[]',
	"signature_url" text,
	"logo_url" text,
	"email" varchar(255),
	"tax_type" varchar(20) DEFAULT 'GST' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" integer,
	"created_ip" varchar(50),
	"updated_ip" varchar(50),
	"validity_end" timestamp,
	"contact_person_name" varchar(255),
	"contact_person_mobile" varchar(20),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "businesses_organization_code_unique" UNIQUE("organization_code")
);
--> statement-breakpoint
CREATE TABLE "business_validity_audit" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"previous_validity_end" timestamp,
	"new_validity_end" timestamp NOT NULL,
	"remarks" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_settings" (
	"business_id" integer PRIMARY KEY NOT NULL,
	"default_due_days" integer,
	"invoice_prefix" varchar(20),
	"invoice_sequence_start" integer,
	"sale_return_prefix" varchar(20),
	"sale_return_sequence_start" integer,
	"purchase_invoice_prefix" varchar(20),
	"purchase_invoice_sequence_start" integer,
	"purchase_return_prefix" varchar(20),
	"purchase_return_sequence_start" integer,
	"receipt_prefix" varchar(20),
	"receipt_sequence_start" integer,
	"payment_prefix" varchar(20),
	"payment_sequence_start" integer,
	"financial_year_start_month" integer,
	"default_selling_price_margin_percent" numeric(15, 2),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" varchar(100) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" integer,
	"updated_by" integer,
	"created_ip" varchar(50),
	"updated_ip" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_categories_business_name" UNIQUE("business_id","name")
);
--> statement-breakpoint
CREATE TABLE "idempotency_keys" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"idempotency_key" varchar(255) NOT NULL,
	"endpoint" varchar(255) NOT NULL,
	"request_hash" varchar(64) NOT NULL,
	"response_status" integer NOT NULL,
	"response_body" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"expires_at" timestamp NOT NULL,
	CONSTRAINT "uq_idempotency_business_key" UNIQUE("business_id","idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "invoice_communications" (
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
CREATE TABLE "credit_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"invoice_id" integer NOT NULL,
	"credit_note_number" varchar(50) NOT NULL,
	"amount" numeric(15, 2) NOT NULL,
	"reason" text,
	"status" varchar(20) DEFAULT 'DRAFT' NOT NULL,
	"affects_inventory" boolean DEFAULT false NOT NULL,
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp,
	"created_by" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_credit_notes_business_number" UNIQUE("business_id","credit_note_number")
);
--> statement-breakpoint
CREATE TABLE "invoice_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"invoice_id" integer NOT NULL,
	"item_id" integer,
	"stock_entry_id" integer,
	"line_description" text,
	"line_hsn_code" varchar(20),
	"line_sac_code" varchar(20),
	"quantity" numeric(15, 2) NOT NULL,
	"unit_price" numeric(15, 2) NOT NULL,
	"selling_price" numeric(15, 2),
	"discount_percent" numeric(5, 2) DEFAULT '0',
	"discount_amount" numeric(15, 2) DEFAULT '0',
	"line_total" numeric(15, 2) NOT NULL,
	"cgst_rate" numeric(5, 2) DEFAULT '0',
	"sgst_rate" numeric(5, 2) DEFAULT '0',
	"igst_rate" numeric(5, 2) DEFAULT '0',
	"cgst_amount" numeric(15, 2) DEFAULT '0',
	"sgst_amount" numeric(15, 2) DEFAULT '0',
	"igst_amount" numeric(15, 2) DEFAULT '0',
	"source_invoice_item_id" integer,
	"created_by" integer,
	"created_ip" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"party_id" integer NOT NULL,
	"party_consignee_id" integer,
	"consignee_name" varchar(255),
	"consignee_phone" varchar(20),
	"consignee_email" varchar(255),
	"consignee_address" text,
	"consignee_city" varchar(100),
	"consignee_state" varchar(100),
	"consignee_postal_code" varchar(10),
	"invoice_number" varchar(50) NOT NULL,
	"invoice_date" timestamp NOT NULL,
	"due_date" timestamp,
	"original_bill_number" varchar(100),
	"original_bill_date" timestamp,
	"payment_terms_days" integer,
	"financial_year" varchar(9),
	"invoice_type" varchar(30) DEFAULT 'SALE_INVOICE' NOT NULL,
	"status" varchar(20) DEFAULT 'DRAFT' NOT NULL,
	"sub_total" numeric(15, 2) NOT NULL,
	"discount_amount" numeric(15, 2) DEFAULT '0',
	"discount_percent" numeric(5, 2) DEFAULT '0',
	"round_off_amount" numeric(15, 2) DEFAULT '0',
	"cgst_amount" numeric(15, 2) DEFAULT '0',
	"sgst_amount" numeric(15, 2) DEFAULT '0',
	"igst_amount" numeric(15, 2) DEFAULT '0',
	"total_tax" numeric(15, 2) DEFAULT '0',
	"total_amount" numeric(15, 2) NOT NULL,
	"paid_amount" numeric(15, 2) DEFAULT '0',
	"selling_price_margin_percent" numeric(15, 2),
	"source_invoice_id" integer,
	"notes" text,
	"cancellation_reason" text,
	"storage_path" varchar(255),
	"is_deleted" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp,
	"created_by" integer,
	"organization_code" varchar(6),
	"party_code" varchar(50),
	"debit_credit_indicator" varchar(1),
	"created_ip" varchar(50),
	"updated_ip" varchar(50),
	"finalized_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_invoices_business_fy_invoice_number" UNIQUE("business_id","financial_year","invoice_number")
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"party_id" integer,
	"invoice_id" integer,
	"amount" numeric(15, 2) NOT NULL,
	"payment_method" varchar(50) NOT NULL,
	"reference_number" varchar(100),
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"payment_category" varchar(40),
	"payment_number" varchar(50),
	"financial_year" varchar(9),
	"payee_name" varchar(200),
	"expense_category" varchar(80),
	"storage_path" varchar(255),
	"created_by" integer,
	"created_ip" varchar(50),
	CONSTRAINT "uq_payments_business_fy_number" UNIQUE("business_id","financial_year","payment_number")
);
--> statement-breakpoint
CREATE TABLE "otp_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"otp" varchar(6) NOT NULL,
	"purpose" varchar(20) NOT NULL,
	"user_id" integer,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "parties" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"party_code" varchar(50) NOT NULL,
	"name" varchar(255) NOT NULL,
	"type" varchar(20) DEFAULT 'CUSTOMER' NOT NULL,
	"gstin" varchar(15),
	"email" varchar(255),
	"phone" varchar(20),
	"address" text,
	"city" varchar(100),
	"state" varchar(100),
	"postal_code" varchar(10),
	"opening_balance" numeric(15, 2) DEFAULT '0',
	"contact_person_name" varchar(255),
	"contact_person_mobile" varchar(20),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" integer,
	"updated_by" integer,
	"created_ip" varchar(50),
	"updated_ip" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_parties_business_party_code" UNIQUE("business_id","party_code")
);
--> statement-breakpoint
CREATE TABLE "party_consignees" (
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
CREATE TABLE "party_ledger_entries" (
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
CREATE TABLE "password_reset_tokens" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"expires_at" timestamp NOT NULL,
	"used_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"item_code" varchar(50) NOT NULL,
	"name" varchar(255) NOT NULL,
	"type" varchar(20) DEFAULT 'STOCK' NOT NULL,
	"hsn_code" varchar(8),
	"sac_code" varchar(6),
	"category_id" integer,
	"unit" varchar(50) DEFAULT 'nos' NOT NULL,
	"description" text,
	"is_taxable" boolean DEFAULT true NOT NULL,
	"tax_type" varchar(20) DEFAULT 'GST' NOT NULL,
	"cgst_rate" numeric(5, 2) DEFAULT '0',
	"sgst_rate" numeric(5, 2) DEFAULT '0',
	"igst_rate" numeric(5, 2) DEFAULT '0',
	"other_tax_name" varchar(100),
	"other_tax_rate" numeric(5, 2) DEFAULT '0',
	"min_stock_threshold" numeric(15, 2),
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" integer,
	"updated_by" integer,
	"created_ip" varchar(50),
	"updated_ip" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "uq_items_business_item_code" UNIQUE("business_id","item_code")
);
--> statement-breakpoint
CREATE TABLE "stock_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"entry_source" varchar(30) DEFAULT 'ADD_STOCK' NOT NULL,
	"purchase_date" date NOT NULL,
	"quantity" numeric(15, 2) NOT NULL,
	"selling_price" numeric(15, 2),
	"purchase_price" numeric(15, 2),
	"supplier_id" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" integer,
	"created_ip" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stock_ledger" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"movement_type" varchar(20) NOT NULL,
	"quantity" numeric(15, 2) NOT NULL,
	"reference_id" integer,
	"reference_type" varchar(20),
	"created_by" integer,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" varchar(255) NOT NULL,
	"first_name" varchar(100),
	"last_name" varchar(100),
	"refresh_token_hash" varchar(255),
	"email_verified_at" timestamp,
	"is_active" boolean DEFAULT true NOT NULL,
	"last_login_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_login_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"login_at" timestamp DEFAULT now() NOT NULL,
	"ip_address" varchar(50),
	"user_agent" varchar(500),
	"success" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "units" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer,
	"value" varchar(50) NOT NULL,
	"label" varchar(100) NOT NULL,
	"type" varchar(20) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" integer,
	"created_ip" varchar(50),
	"updated_ip" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts" ADD CONSTRAINT "alerts_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_transactions" ADD CONSTRAINT "business_transactions_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_transactions" ADD CONSTRAINT "business_transactions_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_transactions" ADD CONSTRAINT "business_transactions_party_ledger_entry_id_party_ledger_entries_id_fk" FOREIGN KEY ("party_ledger_entry_id") REFERENCES "public"."party_ledger_entries"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_users" ADD CONSTRAINT "business_users_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_users" ADD CONSTRAINT "business_users_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "businesses" ADD CONSTRAINT "businesses_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_validity_audit" ADD CONSTRAINT "business_validity_audit_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_settings" ADD CONSTRAINT "business_settings_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "categories" ADD CONSTRAINT "categories_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "idempotency_keys" ADD CONSTRAINT "idempotency_keys_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_communications" ADD CONSTRAINT "invoice_communications_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_communications" ADD CONSTRAINT "invoice_communications_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_notes" ADD CONSTRAINT "credit_notes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_stock_entry_id_stock_entries_id_fk" FOREIGN KEY ("stock_entry_id") REFERENCES "public"."stock_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_party_consignee_id_party_consignees_id_fk" FOREIGN KEY ("party_consignee_id") REFERENCES "public"."party_consignees"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "otp_tokens" ADD CONSTRAINT "otp_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties" ADD CONSTRAINT "parties_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties" ADD CONSTRAINT "parties_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parties" ADD CONSTRAINT "parties_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_consignees" ADD CONSTRAINT "party_consignees_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_ledger_entries" ADD CONSTRAINT "party_ledger_entries_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "party_ledger_entries" ADD CONSTRAINT "party_ledger_entries_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_allocations" ADD CONSTRAINT "receipt_allocations_receipt_id_receipts_id_fk" FOREIGN KEY ("receipt_id") REFERENCES "public"."receipts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipt_allocations" ADD CONSTRAINT "receipt_allocations_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_party_id_parties_id_fk" FOREIGN KEY ("party_id") REFERENCES "public"."parties"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "receipts" ADD CONSTRAINT "receipts_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_supplier_id_parties_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."parties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_login_log" ADD CONSTRAINT "user_login_log_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "units" ADD CONSTRAINT "units_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_alerts_business_id" ON "alerts" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_alerts_item_id" ON "alerts" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "idx_alerts_type" ON "alerts" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_alerts_business_unread" ON "alerts" USING btree ("business_id","is_read");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_business_id" ON "audit_logs" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_user_id" ON "audit_logs" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_action" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "idx_audit_logs_created_at" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_business_transactions_business_created" ON "business_transactions" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE INDEX "idx_business_transactions_party" ON "business_transactions" USING btree ("business_id","party_id");--> statement-breakpoint
CREATE INDEX "idx_business_transactions_kind" ON "business_transactions" USING btree ("business_id","kind");--> statement-breakpoint
CREATE INDEX "idx_business_users_business_id" ON "business_users" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_business_users_user_id" ON "business_users" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_businesses_owner_id" ON "businesses" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "idx_businesses_gstin" ON "businesses" USING btree ("gstin");--> statement-breakpoint
CREATE INDEX "idx_businesses_org_code" ON "businesses" USING btree ("organization_code");--> statement-breakpoint
CREATE INDEX "idx_businesses_country" ON "businesses" USING btree ("country");--> statement-breakpoint
CREATE INDEX "idx_businesses_business_type" ON "businesses" USING btree ("business_type");--> statement-breakpoint
CREATE INDEX "idx_business_settings_business_id" ON "business_settings" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_categories_business_id" ON "categories" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_idempotency_business_id" ON "idempotency_keys" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_idempotency_expires_at" ON "idempotency_keys" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_invoice_communications_invoice_id" ON "invoice_communications" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_invoice_communications_business_id" ON "invoice_communications" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_credit_notes_business_id" ON "credit_notes" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_credit_notes_invoice_id" ON "credit_notes" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_credit_notes_business_deleted" ON "credit_notes" USING btree ("business_id","is_deleted");--> statement-breakpoint
CREATE INDEX "idx_invoice_items_invoice_id" ON "invoice_items" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_invoice_items_item_id" ON "invoice_items" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "idx_invoice_items_stock_entry_id" ON "invoice_items" USING btree ("stock_entry_id");--> statement-breakpoint
CREATE INDEX "idx_invoice_items_source_invoice_item_id" ON "invoice_items" USING btree ("source_invoice_item_id");--> statement-breakpoint
CREATE INDEX "idx_invoices_business_id" ON "invoices" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_invoices_party_id" ON "invoices" USING btree ("party_id");--> statement-breakpoint
CREATE INDEX "idx_invoices_status" ON "invoices" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_invoices_type" ON "invoices" USING btree ("invoice_type");--> statement-breakpoint
CREATE INDEX "idx_invoices_invoice_date" ON "invoices" USING btree ("invoice_date");--> statement-breakpoint
CREATE INDEX "idx_invoices_business_deleted" ON "invoices" USING btree ("business_id","is_deleted");--> statement-breakpoint
CREATE INDEX "idx_invoices_business_status" ON "invoices" USING btree ("business_id","status");--> statement-breakpoint
CREATE INDEX "idx_payments_business_id" ON "payments" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_payments_party_id" ON "payments" USING btree ("party_id");--> statement-breakpoint
CREATE INDEX "idx_payments_invoice_id" ON "payments" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_payments_payment_category" ON "payments" USING btree ("payment_category");--> statement-breakpoint
CREATE INDEX "idx_otp_email" ON "otp_tokens" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_otp_user_id" ON "otp_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_otp_expires_at" ON "otp_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_parties_business_id" ON "parties" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_parties_type" ON "parties" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_parties_gstin" ON "parties" USING btree ("gstin");--> statement-breakpoint
CREATE INDEX "idx_parties_business_active" ON "parties" USING btree ("business_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_party_consignees_party_id" ON "party_consignees" USING btree ("party_id");--> statement-breakpoint
CREATE INDEX "idx_party_ledger_entries_business_party" ON "party_ledger_entries" USING btree ("business_id","party_id");--> statement-breakpoint
CREATE INDEX "idx_party_ledger_entries_created_at" ON "party_ledger_entries" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "idx_receipt_allocations_receipt_id" ON "receipt_allocations" USING btree ("receipt_id");--> statement-breakpoint
CREATE INDEX "idx_receipt_allocations_invoice_id" ON "receipt_allocations" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "idx_receipts_business_id" ON "receipts" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_receipts_party_id" ON "receipts" USING btree ("party_id");--> statement-breakpoint
CREATE INDEX "idx_receipts_received_at" ON "receipts" USING btree ("received_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_password_reset_token_hash" ON "password_reset_tokens" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "idx_password_reset_user_id" ON "password_reset_tokens" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_password_reset_expires_at" ON "password_reset_tokens" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "idx_password_reset_used_at" ON "password_reset_tokens" USING btree ("used_at");--> statement-breakpoint
CREATE INDEX "idx_items_business_id" ON "items" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_items_type" ON "items" USING btree ("type");--> statement-breakpoint
CREATE INDEX "idx_items_hsn_code" ON "items" USING btree ("hsn_code");--> statement-breakpoint
CREATE INDEX "idx_items_category_id" ON "items" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_items_business_active" ON "items" USING btree ("business_id","is_active");--> statement-breakpoint
CREATE INDEX "idx_items_business_name" ON "items" USING btree ("business_id","name");--> statement-breakpoint
CREATE INDEX "idx_stock_entries_business_id" ON "stock_entries" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_stock_entries_item_id" ON "stock_entries" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "idx_stock_entries_supplier_id" ON "stock_entries" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX "idx_stock_entries_purchase_date" ON "stock_entries" USING btree ("purchase_date");--> statement-breakpoint
CREATE INDEX "idx_stock_ledger_business_id" ON "stock_ledger" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_stock_ledger_item_id" ON "stock_ledger" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "idx_stock_ledger_movement_type" ON "stock_ledger" USING btree ("movement_type");--> statement-breakpoint
CREATE INDEX "idx_stock_ledger_reference_id" ON "stock_ledger" USING btree ("reference_id");--> statement-breakpoint
CREATE INDEX "idx_users_email" ON "users" USING btree ("email");--> statement-breakpoint
CREATE INDEX "idx_user_login_log_user_id" ON "user_login_log" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "idx_user_login_log_login_at" ON "user_login_log" USING btree ("login_at");--> statement-breakpoint
CREATE INDEX "idx_units_business_id" ON "units" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_units_type" ON "units" USING btree ("type");
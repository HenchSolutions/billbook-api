ALTER TABLE "invoices" ADD COLUMN "original_bill_number" varchar(100);--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "original_bill_date" timestamp;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "payment_terms_days" integer;
ALTER TABLE "business_settings" ADD COLUMN "sale_return_prefix" varchar(20);--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "sale_return_sequence_start" integer;--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "purchase_invoice_prefix" varchar(20);--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "purchase_invoice_sequence_start" integer;--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "purchase_return_prefix" varchar(20);--> statement-breakpoint
ALTER TABLE "business_settings" ADD COLUMN "purchase_return_sequence_start" integer;
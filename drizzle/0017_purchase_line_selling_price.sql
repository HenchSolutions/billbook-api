ALTER TABLE "invoices" ADD COLUMN "selling_price_margin_percent" numeric(15, 2);--> statement-breakpoint
ALTER TABLE "invoice_items" ADD COLUMN "selling_price" numeric(15, 2);

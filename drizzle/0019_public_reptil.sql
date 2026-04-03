ALTER TABLE "invoice_items" ADD COLUMN "source_invoice_item_id" integer;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "source_invoice_id" integer;--> statement-breakpoint
CREATE INDEX "idx_invoice_items_source_invoice_item_id" ON "invoice_items" USING btree ("source_invoice_item_id");
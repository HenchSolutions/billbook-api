ALTER TABLE "invoice_items" ADD COLUMN "stock_entry_id" integer;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "invoice_type" varchar(30) DEFAULT 'SALE_INVOICE' NOT NULL;--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "round_off_amount" numeric(15, 2) DEFAULT '0';--> statement-breakpoint
ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_stock_entry_id_stock_entries_id_fk" FOREIGN KEY ("stock_entry_id") REFERENCES "public"."stock_entries"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_invoice_items_stock_entry_id" ON "invoice_items" USING btree ("stock_entry_id");--> statement-breakpoint
CREATE INDEX "idx_invoices_type" ON "invoices" USING btree ("invoice_type");
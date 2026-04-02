ALTER TABLE "invoice_items" ALTER COLUMN "item_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD COLUMN "line_description" text;--> statement-breakpoint
ALTER TABLE "invoice_items" ADD COLUMN "line_hsn_code" varchar(20);--> statement-breakpoint
ALTER TABLE "invoice_items" ADD COLUMN "line_sac_code" varchar(20);
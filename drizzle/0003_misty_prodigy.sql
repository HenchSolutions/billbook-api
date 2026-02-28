CREATE TABLE IF NOT EXISTS "categories" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" varchar(100) NOT NULL,
	CONSTRAINT "uq_categories_business_name" UNIQUE("business_id","name")
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "stock_entries" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"purchase_date" date NOT NULL,
	"quantity" numeric(15, 2) NOT NULL,
	"selling_price" numeric(15, 2),
	"purchase_price" numeric(15, 2),
	"supplier_id" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'products') THEN ALTER TABLE "products" RENAME TO "items"; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'invoice_items' AND column_name = 'product_id') THEN ALTER TABLE "invoice_items" RENAME COLUMN "product_id" TO "item_id"; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tax_configs' AND column_name = 'product_id') THEN ALTER TABLE "tax_configs" RENAME COLUMN "product_id" TO "item_id"; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'stock_ledger' AND column_name = 'product_id') THEN ALTER TABLE "stock_ledger" RENAME COLUMN "product_id" TO "item_id"; END IF; END $$;--> statement-breakpoint
DO $$ BEGIN IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'stock_entries' AND column_name = 'product_id') THEN ALTER TABLE "stock_entries" RENAME COLUMN "product_id" TO "item_id"; END IF; END $$;--> statement-breakpoint
ALTER TABLE "invoice_items" DROP CONSTRAINT IF EXISTS "invoice_items_product_id_products_id_fk";
--> statement-breakpoint
ALTER TABLE "items" DROP CONSTRAINT IF EXISTS "products_business_id_businesses_id_fk";
--> statement-breakpoint
ALTER TABLE "tax_configs" DROP CONSTRAINT IF EXISTS "tax_configs_product_id_products_id_fk";
--> statement-breakpoint
ALTER TABLE "stock_ledger" DROP CONSTRAINT IF EXISTS "stock_ledger_product_id_products_id_fk";
--> statement-breakpoint
DROP INDEX IF EXISTS "idx_invoice_items_product_id";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_products_business_id";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_products_type";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_products_hsn_code";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_products_business_deleted";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_tax_configs_product_id";--> statement-breakpoint
DROP INDEX IF EXISTS "idx_stock_ledger_product_id";--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "items" ADD COLUMN "category_id" integer; EXCEPTION WHEN duplicate_column THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "items" ADD COLUMN "is_taxable" boolean DEFAULT true NOT NULL; EXCEPTION WHEN duplicate_column THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "items" ADD COLUMN "tax_type" varchar(20) DEFAULT 'GST' NOT NULL; EXCEPTION WHEN duplicate_column THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "items" ADD COLUMN "other_tax_name" varchar(100); EXCEPTION WHEN duplicate_column THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "items" ADD COLUMN "other_tax_rate" numeric(5, 2) DEFAULT '0'; EXCEPTION WHEN duplicate_column THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "categories" ADD CONSTRAINT "categories_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "stock_entries" ADD CONSTRAINT "stock_entries_supplier_id_parties_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."parties"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_categories_business_id" ON "categories" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_stock_entries_business_id" ON "stock_entries" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_stock_entries_item_id" ON "stock_entries" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_stock_entries_supplier_id" ON "stock_entries" USING btree ("supplier_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_stock_entries_purchase_date" ON "stock_entries" USING btree ("purchase_date");--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "invoice_items" ADD CONSTRAINT "invoice_items_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "items" ADD CONSTRAINT "items_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "items" ADD CONSTRAINT "items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "tax_configs" ADD CONSTRAINT "tax_configs_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN ALTER TABLE "stock_ledger" ADD CONSTRAINT "stock_ledger_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_invoice_items_item_id" ON "invoice_items" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_items_business_id" ON "items" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_items_type" ON "items" USING btree ("type");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_items_hsn_code" ON "items" USING btree ("hsn_code");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_items_category_id" ON "items" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_items_business_deleted" ON "items" USING btree ("business_id","is_deleted");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_items_business_name" ON "items" USING btree ("business_id","name");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_tax_configs_item_id" ON "tax_configs" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_stock_ledger_item_id" ON "stock_ledger" USING btree ("item_id");--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN IF EXISTS "selling_price";--> statement-breakpoint
ALTER TABLE "items" DROP COLUMN IF EXISTS "purchase_price";
CREATE TABLE "invoice_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(200) NOT NULL,
	"slug" varchar(120) NOT NULL,
	"scope" varchar(20) DEFAULT 'PLATFORM' NOT NULL,
	"owner_business_id" integer,
	"is_archived" boolean DEFAULT false NOT NULL,
	"created_by" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "invoice_templates_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "invoice_template_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"template_id" integer NOT NULL,
	"version" integer NOT NULL,
	"status" varchar(20) DEFAULT 'DRAFT' NOT NULL,
	"raw_html_storage_path" text,
	"transformed_html_storage_path" text NOT NULL,
	"transformed_css_storage_path" text,
	"placeholder_manifest" jsonb,
	"ai_notes" text,
	"preview_pdf_storage_path" text,
	"created_by" integer,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoice_template_assignments" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer,
	"template_version_id" integer NOT NULL,
	"is_platform_default" boolean DEFAULT false NOT NULL,
	"created_by" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "invoices" ADD COLUMN "invoice_template_version_id" integer;--> statement-breakpoint
ALTER TABLE "invoice_templates" ADD CONSTRAINT "invoice_templates_owner_business_id_businesses_id_fk" FOREIGN KEY ("owner_business_id") REFERENCES "public"."businesses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_templates" ADD CONSTRAINT "invoice_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_template_versions" ADD CONSTRAINT "invoice_template_versions_template_id_invoice_templates_id_fk" FOREIGN KEY ("template_id") REFERENCES "public"."invoice_templates"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_template_versions" ADD CONSTRAINT "invoice_template_versions_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_template_assignments" ADD CONSTRAINT "invoice_template_assignments_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_template_assignments" ADD CONSTRAINT "invoice_template_assignments_template_version_id_invoice_template_versions_id_fk" FOREIGN KEY ("template_version_id") REFERENCES "public"."invoice_template_versions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoice_template_assignments" ADD CONSTRAINT "invoice_template_assignments_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_invoice_template_version_id_invoice_template_versions_id_fk" FOREIGN KEY ("invoice_template_version_id") REFERENCES "public"."invoice_template_versions"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_invoice_templates_scope" ON "invoice_templates" USING btree ("scope");--> statement-breakpoint
CREATE INDEX "idx_invoice_templates_owner_business_id" ON "invoice_templates" USING btree ("owner_business_id");--> statement-breakpoint
CREATE INDEX "idx_invoice_template_versions_template_id" ON "invoice_template_versions" USING btree ("template_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_invoice_template_versions_template_version" ON "invoice_template_versions" USING btree ("template_id","version");--> statement-breakpoint
CREATE INDEX "idx_invoice_template_versions_status" ON "invoice_template_versions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "idx_invoice_template_assignments_business_id" ON "invoice_template_assignments" USING btree ("business_id");--> statement-breakpoint
CREATE INDEX "idx_invoice_template_assignments_template_version_id" ON "invoice_template_assignments" USING btree ("template_version_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_invoice_template_assignments_business" ON "invoice_template_assignments" USING btree ("business_id") WHERE "invoice_template_assignments"."business_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_invoice_template_assignments_platform_default" ON "invoice_template_assignments" USING btree ("is_platform_default") WHERE "invoice_template_assignments"."is_platform_default" = true;

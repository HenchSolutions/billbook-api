CREATE TABLE "business_types" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer,
	"name" varchar(100) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" integer,
	"created_ip" varchar(50),
	"updated_ip" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "industry_types" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer,
	"name" varchar(100) NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by" integer,
	"created_ip" varchar(50),
	"updated_ip" varchar(50),
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "business_types" ADD CONSTRAINT "business_types_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_types" ADD CONSTRAINT "business_types_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "industry_types" ADD CONSTRAINT "industry_types_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "industry_types" ADD CONSTRAINT "industry_types_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_business_types_business_id" ON "business_types" USING btree ("business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_business_types_global_name" ON "business_types" USING btree ("name") WHERE "business_types"."business_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_business_types_business_name" ON "business_types" USING btree ("business_id","name") WHERE "business_types"."business_id" is not null;--> statement-breakpoint
CREATE INDEX "idx_industry_types_business_id" ON "industry_types" USING btree ("business_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_industry_types_global_name" ON "industry_types" USING btree ("name") WHERE "industry_types"."business_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "uq_industry_types_business_name" ON "industry_types" USING btree ("business_id","name") WHERE "industry_types"."business_id" is not null;
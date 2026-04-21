CREATE TABLE IF NOT EXISTS "role_groups" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "role_group_permissions" (
	"id" serial PRIMARY KEY NOT NULL,
	"role_group_id" integer NOT NULL,
	"permission_key" varchar(100) NOT NULL,
	CONSTRAINT "uq_role_group_permission" UNIQUE("role_group_id","permission_key")
);
--> statement-breakpoint
ALTER TABLE "role_groups" ADD CONSTRAINT "role_groups_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "role_group_permissions" ADD CONSTRAINT "role_group_permissions_role_group_id_role_groups_id_fk" FOREIGN KEY ("role_group_id") REFERENCES "public"."role_groups"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_role_groups_business_id" ON "role_groups" USING btree ("business_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_role_group_permissions_role_group_id" ON "role_group_permissions" USING btree ("role_group_id");
--> statement-breakpoint
ALTER TABLE "business_users" ADD COLUMN IF NOT EXISTS "role_group_id" integer;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "business_users" ADD CONSTRAINT "business_users_role_group_id_role_groups_id_fk" FOREIGN KEY ("role_group_id") REFERENCES "public"."role_groups"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_business_users_role_group_id" ON "business_users" USING btree ("role_group_id");
--> statement-breakpoint
ALTER TABLE "business_users" DROP COLUMN IF EXISTS "permissions";
--> statement-breakpoint
INSERT INTO "role_groups" ("business_id", "name", "description", "is_active")
SELECT b."id", 'Default (team)', 'Full operational access (same as legacy staff).', true
FROM "businesses" b
WHERE NOT EXISTS (
  SELECT 1 FROM "role_groups" rg WHERE rg."business_id" = b."id" AND rg."name" = 'Default (team)'
);
--> statement-breakpoint
INSERT INTO "role_group_permissions" ("role_group_id", "permission_key")
SELECT rg."id", v.k
FROM "role_groups" rg
CROSS JOIN (VALUES
  ('business.profile.view'),
  ('business.settings.view'),
  ('business.business_types.view'),
  ('business.industry_types.view'),
  ('business.dashboard.view'),
  ('invoice.create'),
  ('invoice.view'),
  ('invoice.update'),
  ('invoice.payment.record'),
  ('invoice.communication'),
  ('invoice.pdf'),
  ('item.create'),
  ('item.view'),
  ('item.update'),
  ('item.stock.view'),
  ('item.stock.manage'),
  ('item.category.create'),
  ('item.category.view'),
  ('item.category.update'),
  ('party.create'),
  ('party.view'),
  ('party.update'),
  ('party.delete'),
  ('party.consignee.manage'),
  ('party.ledger.view'),
  ('party.payment.advance'),
  ('party.statement.view'),
  ('credit_note.create'),
  ('credit_note.view'),
  ('credit_note.update'),
  ('receipt.create'),
  ('receipt.view'),
  ('receipt.update_allocations'),
  ('receipt.pdf'),
  ('payment.outbound.create'),
  ('payment.outbound.view'),
  ('payment.outbound.pdf'),
  ('reports.view'),
  ('tax.view'),
  ('alerts.view'),
  ('alerts.manage')
) AS v(k)
WHERE rg."name" = 'Default (team)'
ON CONFLICT ("role_group_id", "permission_key") DO NOTHING;
--> statement-breakpoint
UPDATE "business_users" bu
SET "role_group_id" = rg."id", "updated_at" = now()
FROM "role_groups" rg
WHERE bu."business_id" = rg."business_id"
  AND bu."role" = 'STAFF'
  AND rg."name" = 'Default (team)';

CREATE TABLE "business_validity_audit" (
	"id" serial PRIMARY KEY NOT NULL,
	"business_id" integer NOT NULL,
	"previous_validity_end" timestamp,
	"new_validity_end" timestamp NOT NULL,
	"remarks" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "business_validity_audit" ADD CONSTRAINT "business_validity_audit_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO "users" ("email", "password_hash", "first_name", "last_name", "is_active", "email_verified_at")
SELECT 'admin@henchsolutions.com', '$2a$10$3wqY8picNBa9bMjOfGW8VulELe/5ySyzAnQdwsWNTHubYw8y/P5EC', 'Platform', 'Admin', true, NOW()
WHERE NOT EXISTS (SELECT 1 FROM "users" WHERE "email" = 'admin@henchsolutions.com');
--> statement-breakpoint
INSERT INTO "businesses" ("owner_id", "name", "organization_code", "country", "tax_type", "financial_year_start", "is_active", "created_by", "validity_end")
SELECT u."id", 'Billbook Platform Admin', 'ADMIN0', 'India', 'GST', 4, true, u."id", NULL
FROM "users" u
WHERE u."email" = 'admin@henchsolutions.com'
AND NOT EXISTS (SELECT 1 FROM "businesses" WHERE "organization_code" = 'ADMIN0');
--> statement-breakpoint
INSERT INTO "business_users" ("business_id", "user_id", "role", "is_active")
SELECT b."id", u."id", 'ADMIN', true
FROM "businesses" b
JOIN "users" u ON u."email" = 'admin@henchsolutions.com'
WHERE b."organization_code" = 'ADMIN0'
AND NOT EXISTS (
  SELECT 1 FROM "business_users" bu WHERE bu."business_id" = b."id" AND bu."user_id" = u."id"
);
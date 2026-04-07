-- Platform admin: login via /auth/admin/login with org code ADMIN0 (see src/constants/admin.ts).
-- Password is bcrypt (10 rounds), same default as BCRYPT_ROUNDS in config.
INSERT INTO "users" ("email", "password_hash", "first_name", "last_name", "email_verified_at", "is_active")
VALUES (
	'admin@henchsolutions.com',
	'$2a$10$y69r/qNJQ/22DwAONtMkieFvWjgzYOFVuToMTQlUXeG6Ukd4sUtUO',
	'Platform',
	'Admin',
	now(),
	true
)
ON CONFLICT ("email") DO NOTHING;--> statement-breakpoint
INSERT INTO "businesses" (
	"owner_id",
	"name",
	"organization_code",
	"created_by"
)
SELECT u.id, 'Platform Admin', 'ADMIN0', u.id
FROM "users" u
WHERE u.email = 'admin@henchsolutions.com'
	AND NOT EXISTS (SELECT 1 FROM "businesses" b WHERE b."organization_code" = 'ADMIN0');--> statement-breakpoint
INSERT INTO "business_users" ("business_id", "user_id", "role", "is_active")
SELECT b.id, u.id, 'ADMIN', true
FROM "businesses" b
	CROSS JOIN "users" u
WHERE b."organization_code" = 'ADMIN0'
	AND u.email = 'admin@henchsolutions.com'
	AND NOT EXISTS (
		SELECT 1
		FROM "business_users" bu
		WHERE bu."business_id" = b.id
			AND bu."user_id" = u.id
	);

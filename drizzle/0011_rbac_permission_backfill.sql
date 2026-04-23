-- Data-only RBAC backfill to preserve practical access for existing role groups
-- after stricter permission enforcement.

INSERT INTO "role_group_permissions" ("role_group_id", "permission_key")
SELECT rgp."role_group_id", 'item.adjust_stock'
FROM "role_group_permissions" rgp
WHERE rgp."permission_key" = 'item.stock.manage'
ON CONFLICT ("role_group_id", "permission_key") DO NOTHING;

--> statement-breakpoint
INSERT INTO "role_group_permissions" ("role_group_id", "permission_key")
SELECT rgp."role_group_id", 'receipt.pdf'
FROM "role_group_permissions" rgp
WHERE rgp."permission_key" = 'receipt.view'
ON CONFLICT ("role_group_id", "permission_key") DO NOTHING;

--> statement-breakpoint
INSERT INTO "role_group_permissions" ("role_group_id", "permission_key")
SELECT rgp."role_group_id", 'payment.outbound.pdf'
FROM "role_group_permissions" rgp
WHERE rgp."permission_key" = 'payment.outbound.view'
ON CONFLICT ("role_group_id", "permission_key") DO NOTHING;

--> statement-breakpoint
INSERT INTO "role_group_permissions" ("role_group_id", "permission_key")
SELECT rgp."role_group_id", 'alerts.manage'
FROM "role_group_permissions" rgp
WHERE rgp."permission_key" = 'alerts.view'
ON CONFLICT ("role_group_id", "permission_key") DO NOTHING;

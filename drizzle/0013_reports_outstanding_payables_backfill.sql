-- Payables register RBAC: rename legacy `page.reports.outstanding_payables` to
-- `page.reports.payables_register`, then grant payables register to role groups that have purchase register.

-- 1) Drop legacy rows when the same role group already has the canonical key (avoids unique conflicts).
DELETE FROM "role_group_permissions" AS rgp
USING "role_group_permissions" AS canonical
WHERE rgp."permission_key" = 'page.reports.outstanding_payables'
  AND canonical."role_group_id" = rgp."role_group_id"
  AND canonical."permission_key" = 'page.reports.payables_register';

--> statement-breakpoint

-- 2) Rename any remaining obsolete key to canonical.
UPDATE "role_group_permissions"
SET "permission_key" = 'page.reports.payables_register'
WHERE "permission_key" = 'page.reports.outstanding_payables';

--> statement-breakpoint

-- 3) Ensure purchase-register role groups get payables register.
INSERT INTO "role_group_permissions" ("role_group_id", "permission_key")
SELECT rgp."role_group_id", 'page.reports.payables_register'
FROM "role_group_permissions" rgp
WHERE rgp."permission_key" = 'page.reports.purchase_register'
ON CONFLICT ("role_group_id", "permission_key") DO NOTHING;

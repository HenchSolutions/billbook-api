-- After 0014: backfill `business_bank_accounts` from legacy `businesses` bank columns, then drop those columns.
-- 1) Copy only when the business has no bank-account rows yet and all legacy bank fields are non-empty.
-- 2) Remove duplicate columns; canonical bank data is `business_bank_accounts` only.

INSERT INTO business_bank_accounts (
  business_id,
  label,
  account_holder_name,
  bank_account_number,
  bank_name,
  branch_name,
  ifsc_code,
  bank_city,
  bank_state,
  is_default,
  display_order,
  created_at,
  updated_at
)
SELECT
  b.id,
  'Primary (from profile)',
  trim(b.account_holder_name),
  trim(b.bank_account_number),
  trim(b.bank_name),
  trim(b.branch_name),
  upper(trim(b.ifsc_code)),
  trim(b.bank_city),
  trim(b.bank_state),
  true,
  0,
  now(),
  now()
FROM businesses b
WHERE NOT EXISTS (
  SELECT 1 FROM business_bank_accounts x WHERE x.business_id = b.id
)
AND length(trim(coalesce(b.account_holder_name, ''))) > 0
AND length(trim(coalesce(b.bank_account_number, ''))) > 0
AND length(trim(coalesce(b.bank_name, ''))) > 0
AND length(trim(coalesce(b.branch_name, ''))) > 0
AND length(trim(coalesce(b.ifsc_code, ''))) > 0
AND length(trim(coalesce(b.bank_city, ''))) > 0
AND length(trim(coalesce(b.bank_state, ''))) > 0;

ALTER TABLE "businesses" DROP COLUMN IF EXISTS "account_holder_name";
ALTER TABLE "businesses" DROP COLUMN IF EXISTS "bank_account_number";
ALTER TABLE "businesses" DROP COLUMN IF EXISTS "bank_name";
ALTER TABLE "businesses" DROP COLUMN IF EXISTS "branch_name";
ALTER TABLE "businesses" DROP COLUMN IF EXISTS "ifsc_code";
ALTER TABLE "businesses" DROP COLUMN IF EXISTS "bank_city";
ALTER TABLE "businesses" DROP COLUMN IF EXISTS "bank_state";

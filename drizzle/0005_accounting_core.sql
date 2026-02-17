-- Accounting Core (Party Ledger + Statements + Comms + Settings)

-- 1) Evolve payments to support advance/on-account payments.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS business_id integer;
ALTER TABLE payments ADD COLUMN IF NOT EXISTS party_id integer;

-- Backfill business_id + party_id from invoices for existing rows
UPDATE payments p
SET business_id = i.business_id,
    party_id = i.party_id
FROM invoices i
WHERE p.invoice_id = i.id
  AND (p.business_id IS NULL OR p.party_id IS NULL);

-- Ensure columns are not null (after backfill)
ALTER TABLE payments ALTER COLUMN business_id SET NOT NULL;
ALTER TABLE payments ALTER COLUMN party_id SET NOT NULL;

-- Support payments without invoice_id
ALTER TABLE payments ALTER COLUMN invoice_id DROP NOT NULL;

-- Add FKs (idempotent-ish)
DO $$ BEGIN
  ALTER TABLE payments
    ADD CONSTRAINT fk_payments_business_id
    FOREIGN KEY (business_id) REFERENCES businesses(id) ON DELETE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  ALTER TABLE payments
    ADD CONSTRAINT fk_payments_party_id
    FOREIGN KEY (party_id) REFERENCES parties(id) ON DELETE RESTRICT;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 2) Party ledger entries
DO $$ BEGIN
  CREATE TYPE party_ledger_entry_type AS ENUM (
    'OPENING_BALANCE',
    'INVOICE',
    'PAYMENT',
    'CREDIT_NOTE'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS party_ledger_entries (
  id serial PRIMARY KEY,
  business_id integer NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  party_id integer NOT NULL REFERENCES parties(id) ON DELETE RESTRICT,
  entry_type party_ledger_entry_type NOT NULL,
  reference_id integer,
  reference_type varchar(50),
  debit_amount numeric(15,2),
  credit_amount numeric(15,2),
  running_balance numeric(15,2) NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_party_ledger_entries_business_party
  ON party_ledger_entries (business_id, party_id);
CREATE INDEX IF NOT EXISTS idx_party_ledger_entries_created_at
  ON party_ledger_entries (created_at);

-- Prevent duplicate non-opening ledger writes.
-- (Opening balance adjustments may create multiple OPENING_BALANCE entries.)
CREATE UNIQUE INDEX IF NOT EXISTS uq_party_ledger_entries_ref
  ON party_ledger_entries (business_id, entry_type, reference_type, reference_id)
  WHERE entry_type <> 'OPENING_BALANCE' AND reference_type IS NOT NULL AND reference_id IS NOT NULL;

-- 3) Invoice communications
DO $$ BEGIN
  CREATE TYPE invoice_communication_channel AS ENUM ('EMAIL','WHATSAPP','SMS','MANUAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE invoice_communication_action AS ENUM ('SENT','REMINDER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS invoice_communications (
  id serial PRIMARY KEY,
  business_id integer NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  invoice_id integer NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  channel invoice_communication_channel NOT NULL,
  action invoice_communication_action NOT NULL,
  metadata jsonb,
  action_date date NOT NULL DEFAULT CURRENT_DATE,
  created_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_invoice_communications_invoice_id
  ON invoice_communications (invoice_id);
CREATE INDEX IF NOT EXISTS idx_invoice_communications_business_id
  ON invoice_communications (business_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_invoice_communications_per_day
  ON invoice_communications (business_id, invoice_id, action, action_date);

-- 4) Business settings
CREATE TABLE IF NOT EXISTS business_settings (
  business_id integer PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  default_due_days integer,
  invoice_prefix varchar(20),
  invoice_sequence_start integer,
  financial_year_start_month integer,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_business_settings_business_id
  ON business_settings (business_id);

-- Seed a settings row for existing businesses (defaults preserve current behavior)
INSERT INTO business_settings (business_id, invoice_prefix, invoice_sequence_start, financial_year_start_month)
SELECT b.id, 'INV', 1, b.financial_year_start
FROM businesses b
WHERE NOT EXISTS (
  SELECT 1 FROM business_settings s WHERE s.business_id = b.id
);

-- 5) Backfill party ledger entries from existing data (opening + FINAL invoices + payments + FINAL credit notes)
-- Insert opening balance entries if missing.
INSERT INTO party_ledger_entries (business_id, party_id, entry_type, reference_id, reference_type, debit_amount, credit_amount, running_balance, created_at)
SELECT
  p.business_id,
  p.id,
  'OPENING_BALANCE'::party_ledger_entry_type,
  p.id,
  'PARTY'::varchar,
  CASE WHEN p.opening_balance >= 0 THEN p.opening_balance ELSE NULL END,
  CASE WHEN p.opening_balance < 0 THEN ABS(p.opening_balance) ELSE NULL END,
  0,
  p.created_at
FROM parties p
WHERE p.is_deleted = false
  AND NOT EXISTS (
    SELECT 1 FROM party_ledger_entries e
    WHERE e.business_id = p.business_id
      AND e.party_id = p.id
      AND e.entry_type = 'OPENING_BALANCE'
      AND e.reference_type = 'PARTY'
      AND e.reference_id = p.id
  );

-- Insert FINAL invoice ledger entries if missing.
INSERT INTO party_ledger_entries (business_id, party_id, entry_type, reference_id, reference_type, debit_amount, credit_amount, running_balance, created_at)
SELECT
  i.business_id,
  i.party_id,
  'INVOICE'::party_ledger_entry_type,
  i.id,
  'INVOICE'::varchar,
  i.total_amount,
  NULL,
  0,
  COALESCE(i.finalized_at, i.created_at)
FROM invoices i
WHERE i.status = 'FINAL'
  AND i.is_deleted = false
  AND NOT EXISTS (
    SELECT 1 FROM party_ledger_entries e
    WHERE e.business_id = i.business_id
      AND e.party_id = i.party_id
      AND e.entry_type = 'INVOICE'
      AND e.reference_type = 'INVOICE'
      AND e.reference_id = i.id
  );

-- Insert payment ledger entries if missing.
INSERT INTO party_ledger_entries (business_id, party_id, entry_type, reference_id, reference_type, debit_amount, credit_amount, running_balance, created_at)
SELECT
  p.business_id,
  p.party_id,
  'PAYMENT'::party_ledger_entry_type,
  p.id,
  'PAYMENT'::varchar,
  NULL,
  p.amount,
  0,
  p.created_at
FROM payments p
WHERE NOT EXISTS (
  SELECT 1 FROM party_ledger_entries e
  WHERE e.business_id = p.business_id
    AND e.party_id = p.party_id
    AND e.entry_type = 'PAYMENT'
    AND e.reference_type = 'PAYMENT'
    AND e.reference_id = p.id
);

-- Insert FINAL credit note ledger entries if missing.
INSERT INTO party_ledger_entries (business_id, party_id, entry_type, reference_id, reference_type, debit_amount, credit_amount, running_balance, created_at)
SELECT
  cn.business_id,
  i.party_id,
  'CREDIT_NOTE'::party_ledger_entry_type,
  cn.id,
  'CREDIT_NOTE'::varchar,
  NULL,
  cn.amount,
  0,
  cn.updated_at
FROM credit_notes cn
JOIN invoices i ON i.id = cn.invoice_id
WHERE cn.status = 'FINAL'
  AND cn.is_deleted = false
  AND i.is_deleted = false
  AND NOT EXISTS (
    SELECT 1 FROM party_ledger_entries e
    WHERE e.business_id = cn.business_id
      AND e.party_id = i.party_id
      AND e.entry_type = 'CREDIT_NOTE'
      AND e.reference_type = 'CREDIT_NOTE'
      AND e.reference_id = cn.id
  );

-- Recompute running balances deterministically for all parties.
WITH ordered AS (
  SELECT
    e.id,
    e.business_id,
    e.party_id,
    (COALESCE(e.debit_amount, 0) - COALESCE(e.credit_amount, 0)) AS delta,
    SUM(COALESCE(e.debit_amount, 0) - COALESCE(e.credit_amount, 0)) OVER (
      PARTITION BY e.business_id, e.party_id
      ORDER BY e.created_at, e.id
      ROWS UNBOUNDED PRECEDING
    ) AS running
  FROM party_ledger_entries e
)
UPDATE party_ledger_entries e
SET running_balance = o.running
FROM ordered o
WHERE e.id = o.id;

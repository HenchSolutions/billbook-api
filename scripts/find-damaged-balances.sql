-- Read-only. Lists records damaged by bugs fixed in December 2026. Changes nothing.

-- 1. Bills posted to a party's ledger more than once.
SELECT l.business_id, i.invoice_number, p.name AS party, COUNT(*) AS times_posted, i.total_amount
FROM party_ledger_entries l
JOIN invoices i ON i.id = l.reference_id
JOIN parties p ON p.id = l.party_id
WHERE l.reference_type = 'INVOICE'
GROUP BY l.business_id, i.id, p.name
HAVING COUNT(*) > 1;

-- 2. Credit notes for sale returns that credited the customer a second time.
SELECT cn.business_id, cn.credit_note_number, i.invoice_number AS sale_return, p.name AS party, cn.amount
FROM credit_notes cn
JOIN invoices i ON i.id = cn.invoice_id AND i.invoice_type = 'SALE_RETURN'
JOIN parties p ON p.id = i.party_id
JOIN party_ledger_entries l ON l.reference_type = 'CREDIT_NOTE' AND l.reference_id = cn.id
WHERE cn.is_deleted = false;

-- 3. Stock batches below zero (sold twice, or adjusted too far).
SELECT s.business_id, it.name AS item, s.reference_id AS batch_id, SUM(s.quantity) AS left_in_stock
FROM stock_ledger s
JOIN items it ON it.id = s.item_id
WHERE s.reference_type = 'STOCK_ENTRY'
GROUP BY s.business_id, it.name, s.reference_id
HAVING SUM(s.quantity) < 0;

-- 4. Bill lines where more came back than was sold or bought.
SELECT src.business_id, src.invoice_number, sl.id AS line_id, sl.quantity AS original, SUM(rl.quantity) AS returned
FROM invoice_items rl
JOIN invoices r ON r.id = rl.invoice_id AND r.status = 'FINAL' AND r.is_deleted = false
JOIN invoice_items sl ON sl.id = rl.source_invoice_item_id
JOIN invoices src ON src.id = sl.invoice_id
GROUP BY src.business_id, src.invoice_number, sl.id, sl.quantity
HAVING SUM(rl.quantity) > sl.quantity;

-- 5. Parties whose stored balance is not the sum of their entries (an entry was filed out of order).
SELECT l.business_id, p.name AS party,
  SUM(COALESCE(l.debit_amount, 0) - COALESCE(l.credit_amount, 0)) AS should_be,
  (ARRAY_AGG(l.running_balance ORDER BY l.created_at DESC, l.id DESC))[1] AS shown
FROM party_ledger_entries l
JOIN parties p ON p.id = l.party_id
GROUP BY l.business_id, p.id, p.name
HAVING SUM(COALESCE(l.debit_amount, 0) - COALESCE(l.credit_amount, 0))
  <> (ARRAY_AGG(l.running_balance ORDER BY l.created_at DESC, l.id DESC))[1];

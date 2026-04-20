-- Normalize legacy duplicates before enforcing uniqueness.
-- Keeps the first item (oldest by created_at/id) unchanged and renames later duplicates.
WITH ranked AS (
	SELECT
		id,
		TRIM(name) AS base_name,
		ROW_NUMBER() OVER (
			PARTITION BY business_id, LOWER(TRIM(name))
			ORDER BY created_at ASC, id ASC
		) AS rn
	FROM items
), to_fix AS (
	SELECT
		id,
		LEFT(base_name, 240) || ' #' || id::text AS new_name
	FROM ranked
	WHERE rn > 1
)
UPDATE items i
SET name = f.new_name,
		updated_at = NOW()
FROM to_fix f
WHERE i.id = f.id;

CREATE UNIQUE INDEX IF NOT EXISTS "uq_items_business_name_ci"
ON "items" ("business_id", (LOWER(TRIM("name"))));

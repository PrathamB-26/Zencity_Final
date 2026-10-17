-- Migration 011: unguessable public tracking codes
-- The public docket used to be looked up by the sequential complaint_id, so anyone could
-- walk IDs 1..N. Each complaint now gets a random 12-character hex code (48 bits) that the
-- citizen receives when filing; the public endpoint only accepts this code.
-- Idempotent: databases initialised from schema.sql already have the column.

ALTER TABLE complaints ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(16);

UPDATE complaints
   SET tracking_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
 WHERE tracking_code IS NULL;

ALTER TABLE complaints
    ALTER COLUMN tracking_code SET DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    ALTER COLUMN tracking_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_complaints_tracking_code ON complaints(tracking_code);

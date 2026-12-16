ALTER TABLE complaints ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(16);

UPDATE complaints
   SET tracking_code = upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12))
 WHERE tracking_code IS NULL;

ALTER TABLE complaints
    ALTER COLUMN tracking_code SET DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    ALTER COLUMN tracking_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_complaints_tracking_code ON complaints(tracking_code);

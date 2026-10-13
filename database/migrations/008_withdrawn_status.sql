-- Migration 008: add WITHDRAWN to the complaint status CHECK constraints
-- (Transaction and schema_migrations tracking are handled by backend/scripts/migrate.js)
ALTER TABLE complaints DROP CONSTRAINT IF EXISTS complaints_status_check;
ALTER TABLE complaints ADD CONSTRAINT complaints_status_check CHECK (status IN ('SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN'));
ALTER TABLE complaint_status_history DROP CONSTRAINT IF EXISTS complaint_status_history_new_status_check;
ALTER TABLE complaint_status_history ADD CONSTRAINT complaint_status_history_new_status_check CHECK (new_status IN ('SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN'));

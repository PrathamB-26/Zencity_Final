-- Migration 007: Add due_date index for overdue_complaints view performance
-- (Transaction and schema_migrations tracking are handled by backend/scripts/migrate.js)
CREATE INDEX IF NOT EXISTS idx_complaints_due_date ON complaints(due_date);

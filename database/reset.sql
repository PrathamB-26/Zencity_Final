-- ============================================================================
-- ZENCITY: DATABASE RESET / TEARDOWN SCRIPT (POSTGRESQL)
-- ============================================================================
-- CAUTION: DESTRUCTIVE ACTION
-- This script completely removes all analytical views, transactional tables,
-- audit logs, and migration tracking records from the database.
-- DO NOT EXECUTE ON PRODUCTION DATABASES!
-- ============================================================================

-- Drop Views in reverse dependency order
DROP VIEW IF EXISTS overdue_complaints CASCADE;
DROP VIEW IF EXISTS category_statistics CASCADE;
DROP VIEW IF EXISTS complaint_resolution_statistics CASCADE;
DROP VIEW IF EXISTS ward_complaint_summary CASCADE;
DROP VIEW IF EXISTS department_performance CASCADE;
DROP VIEW IF EXISTS monthly_complaint_statistics CASCADE;

-- Drop Tables in reverse dependency order
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS feedback CASCADE;
DROP TABLE IF EXISTS complaint_status_history CASCADE;
DROP TABLE IF EXISTS complaints CASCADE;
DROP TABLE IF EXISTS categories CASCADE;
DROP TABLE IF EXISTS password_reset_tokens CASCADE;
DROP TABLE IF EXISTS user_session_revocations CASCADE;
DROP TABLE IF EXISTS revoked_tokens CASCADE;
DROP TABLE IF EXISTS users CASCADE;
DROP TABLE IF EXISTS wards CASCADE;
DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS schema_migrations CASCADE;

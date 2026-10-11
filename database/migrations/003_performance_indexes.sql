-- ============================================================================
-- MIGRATION 003: HIGH-CONCURRENCY COMPOSITE PERFORMANCE INDEXES
-- Optimizes citizen, officer, and departmental dashboard query execution plans
-- ============================================================================

CREATE INDEX IF NOT EXISTS idx_complaints_user_status ON complaints(user_id, status);
CREATE INDEX IF NOT EXISTS idx_complaints_officer_status ON complaints(assigned_officer_id, status);
CREATE INDEX IF NOT EXISTS idx_complaints_dept_status ON complaints(department_id, status);

-- Migration 013: "latest N rows for one user" indexes
-- The citizen complaint list and the notification list both run
--   WHERE user_id = $1 ORDER BY created_at DESC LIMIT n
-- Without a matching index PostgreSQL either walks the global created_at index and filters
-- (complaints) or collects every row for the user and sorts them (notifications).
-- Measured on ~100k complaints / 300k notifications (docs/QUERY_PERFORMANCE.md):
--   citizen list page  3.0 ms -> 0.12 ms,  notifications list  5.5 ms -> 0.2 ms.

CREATE INDEX IF NOT EXISTS idx_complaints_user_created ON complaints (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);

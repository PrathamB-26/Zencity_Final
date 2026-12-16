
CREATE INDEX IF NOT EXISTS idx_complaints_user_created ON complaints (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC);

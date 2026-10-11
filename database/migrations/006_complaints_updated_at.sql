-- ============================================================================
-- Migration 006: Add updated_at Column & Automated Timestamp Trigger
-- ============================================================================
-- Tracks exact mutation timestamp on complaint records for auditability,
-- SLA calculation updates, and real-time frontend syncing.
-- ============================================================================

DO $$ 
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'complaints' AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE complaints 
        ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
    END IF;
END $$;

-- Automated trigger function to refresh updated_at on UPDATE
CREATE OR REPLACE FUNCTION update_complaints_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_complaints_updated_at ON complaints;

CREATE TRIGGER trigger_complaints_updated_at
BEFORE UPDATE ON complaints
FOR EACH ROW
EXECUTE FUNCTION update_complaints_updated_at();

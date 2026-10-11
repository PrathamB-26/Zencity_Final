-- ============================================================================
-- MIGRATION 005: POSTGRESQL TRIGRAM GIN SEARCH INDEXES
-- Accelerates ILIKE text search across users and complaints
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_users_name_trgm 
  ON users USING GIN (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_users_email_trgm 
  ON users USING GIN (email gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_complaints_title_trgm 
  ON complaints USING GIN (title gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_complaints_desc_trgm 
  ON complaints USING GIN (description gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_complaints_location_trgm 
  ON complaints USING GIN (location_text gin_trgm_ops);

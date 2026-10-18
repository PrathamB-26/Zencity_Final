-- ============================================================================
-- ZENCITY: SMART CITY COMPLAINT & ANALYTICS PLATFORM
-- DATABASE SCHEMA DEFINITION (POSTGRESQL)
-- ============================================================================
-- Canonical Migration Source: database/migrations/
-- (Tracked sequentially and transactionally by schema_migrations)
--
-- Consolidated Academic Reference:
-- This file (schema.sql) and views.sql provide the complete, consolidated
-- relational DDL for academic inspection, DBMS rubric evaluation, and
-- non-migration manual database initialization.
--
-- DBMS Concepts Demonstrated:
-- 1. Table Creation and Data Types (SERIAL, VARCHAR, TEXT, TIMESTAMP, NUMERIC, BOOLEAN)
-- 2. Constraints: PRIMARY KEY, FOREIGN KEY, UNIQUE, NOT NULL, CHECK, DEFAULT
-- 3. Relationships: 1-to-Many, 1-to-1/0
-- 4. Geographic Data Support: Latitude and Longitude bounded by CHECK constraints
-- 5. B-Tree Indexes for rapid query retrieval and aggregation
--
-- NOTE: For guarded teardowns, see database/reset.sql (or npm run db:reset).
-- This schema definition is non-destructive and idempotent.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. DEPARTMENTS TABLE
-- Represents municipal departments responsible for resolving civic complaints
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS departments (
    department_id SERIAL PRIMARY KEY,
    department_name VARCHAR(100) UNIQUE NOT NULL,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 2. WARDS TABLE
-- City administrative wards and zones for geographic analysis
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS wards (
    ward_id SERIAL PRIMARY KEY,
    ward_name VARCHAR(100) NOT NULL UNIQUE,
    zone VARCHAR(50) NOT NULL,
    center_latitude NUMERIC(9, 6) CHECK (center_latitude BETWEEN -90 AND 90),
    center_longitude NUMERIC(9, 6) CHECK (center_longitude BETWEEN -180 AND 180),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 3. USERS TABLE
-- Handles authentication, roles (CITIZEN, OFFICER, ADMIN), and officer department assignments
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
    user_id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(20),
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'CITIZEN' CHECK (role IN ('CITIZEN', 'OFFICER', 'ADMIN')),
    department_id INT REFERENCES departments(department_id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 4. CATEGORIES TABLE
-- Categorization of civic problems grouped by infrastructure, water, waste, etc.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS categories (
    category_id SERIAL PRIMARY KEY,
    category_name VARCHAR(100) UNIQUE NOT NULL,
    category_group VARCHAR(100) NOT NULL,
    description TEXT,
    default_department_id INT REFERENCES departments(department_id) ON DELETE SET NULL,
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 5. COMPLAINTS TABLE
-- Core table storing reported civic issues with spatial coordinates, status, and SLA due date
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaints (
    complaint_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    category_id INT NOT NULL REFERENCES categories(category_id) ON DELETE RESTRICT,
    department_id INT REFERENCES departments(department_id) ON DELETE SET NULL,
    ward_id INT NOT NULL REFERENCES wards(ward_id) ON DELETE RESTRICT,
    assigned_officer_id INT REFERENCES users(user_id) ON DELETE SET NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL,
    image VARCHAR(255),
    location_text VARCHAR(255),
    latitude NUMERIC(9, 6) CHECK (latitude BETWEEN -90.0 AND 90.0),
    longitude NUMERIC(9, 6) CHECK (longitude BETWEEN -180.0 AND 180.0),
    priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM' CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    status VARCHAR(20) NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN')),
    due_date TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP WITH TIME ZONE,
    -- Random public tracking code (48 bits); the public docket is looked up by this, never by complaint_id
    tracking_code VARCHAR(16) NOT NULL DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
    -- Set when the citizen disputes the resolution (allowed once per complaint)
    disputed_at TIMESTAMP WITH TIME ZONE,
    CONSTRAINT check_resolved_after_created CHECK (resolved_at IS NULL OR resolved_at >= created_at)
);

-- Automated trigger to maintain updated_at timestamp on complaints mutations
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

-- ----------------------------------------------------------------------------
-- 6. COMPLAINT STATUS HISTORY TABLE
-- Maintains immutable audit trail of every status transition for lifecycle tracking and resolution time analysis
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS complaint_status_history (
    history_id SERIAL PRIMARY KEY,
    complaint_id INT NOT NULL REFERENCES complaints(complaint_id) ON DELETE CASCADE,
    old_status VARCHAR(20),
    new_status VARCHAR(20) NOT NULL CHECK (new_status IN ('SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN')),
    changed_by INT REFERENCES users(user_id) ON DELETE SET NULL,
    changed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    remarks TEXT
);

-- ----------------------------------------------------------------------------
-- 7. FEEDBACK TABLE
-- Citizen satisfaction ratings and comments on resolved complaints (1 to 1 relationship with complaint)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS feedback (
    feedback_id SERIAL PRIMARY KEY,
    complaint_id INT NOT NULL UNIQUE REFERENCES complaints(complaint_id) ON DELETE CASCADE,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
    rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ----------------------------------------------------------------------------
-- 8. NOTIFICATIONS TABLE
-- Real-time events delivered to citizens and officers
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS notifications (
    notification_id SERIAL PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    complaint_id INT REFERENCES complaints(complaint_id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL,
    message TEXT NOT NULL,
    is_read BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- ============================================================================
-- TABLE: revoked_tokens (persistent JWT revocation on logout)
-- Also created by migrations/004_token_revocation.sql
-- ============================================================================
CREATE TABLE IF NOT EXISTS revoked_tokens (
    id SERIAL PRIMARY KEY,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    user_id INT REFERENCES users(user_id) ON DELETE CASCADE,
    revoked_at TIMESTAMPTZ DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_hash ON revoked_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_revoked_tokens_expires ON revoked_tokens(expires_at);

-- ============================================================================
-- TABLES: password_reset_tokens, user_session_revocations
-- Also created by migrations/010_persistent_auth_state.sql
-- ============================================================================
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_expires ON password_reset_tokens(expires_at);

CREATE TABLE IF NOT EXISTS user_session_revocations (
    user_id INT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    revoked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- PERFORMANCE INDEXES (DBMS Concept: Indexing for fast searches and aggregation)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority);
CREATE INDEX IF NOT EXISTS idx_complaints_category_id ON complaints(category_id);
CREATE INDEX IF NOT EXISTS idx_complaints_department_id ON complaints(department_id);
CREATE INDEX IF NOT EXISTS idx_complaints_ward_id ON complaints(ward_id);
CREATE INDEX IF NOT EXISTS idx_complaints_user_id ON complaints(user_id);
CREATE INDEX IF NOT EXISTS idx_complaints_officer_id ON complaints(assigned_officer_id);
CREATE INDEX IF NOT EXISTS idx_complaints_created_at ON complaints(created_at);
CREATE INDEX IF NOT EXISTS idx_complaints_due_date ON complaints(due_date);
CREATE INDEX IF NOT EXISTS idx_complaints_coordinates ON complaints(latitude, longitude);
CREATE UNIQUE INDEX IF NOT EXISTS idx_complaints_tracking_code ON complaints(tracking_code);

CREATE INDEX IF NOT EXISTS idx_history_complaint_id ON complaint_status_history(complaint_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
-- "Latest N for one user" (citizen complaint list, notification list); see migration 013
CREATE INDEX IF NOT EXISTS idx_complaints_user_created ON complaints(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_complaints_user_status ON complaints(user_id, status);
CREATE INDEX IF NOT EXISTS idx_complaints_officer_status ON complaints(assigned_officer_id, status);
CREATE INDEX IF NOT EXISTS idx_complaints_dept_status ON complaints(department_id, status);

-- Trigram GIN Text Search Indexes (pg_trgm for accelerated ILIKE filtering)
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_users_name_trgm ON users USING GIN (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_users_email_trgm ON users USING GIN (email gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_complaints_title_trgm ON complaints USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_complaints_desc_trgm ON complaints USING GIN (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_complaints_location_trgm ON complaints USING GIN (location_text gin_trgm_ops);

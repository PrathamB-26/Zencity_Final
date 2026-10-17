# Graph Report - Zencity-main  (2026-10-14)

## Corpus Check
- 195 files · ~466,669 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 16 file(s) not represented in the graph (top: (none) 10, .example 4, .conf 1)

## Summary
- 1372 nodes · 2828 edges · 93 communities (73 shown, 20 thin omitted)
- Extraction: 97% EXTRACTED · 3% INFERRED · 0% AMBIGUOUS · INFERRED: 91 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `27c52d06`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- react
- App.jsx
- Database Schema & Tables
- frontend/.eslintrc.json
- performance_benchmark_runner.js
- security_and_rbac.test.js
- Express Server Entrypoint
- main.py
- test_api_baseline.py
- Node.js Package Manifest & Dependencies
- disposable_db_lifecycle.test.js
- Analytics Controller & CSV Exports
- auth.js
- categoryController.js
- Node.js Package Manifest & Dependencies
- database_integrity.test.js
- new_features.test.js
- performance_and_scalability.test.js
- Database Schema & Tables
- api.py
- backend/package.json
- frontend/package.json
- authController.js
- Node.js Package Manifest & Dependencies
- complaintController.js
- upload.js
- Database Schema & Tables
- Database Schema & Tables
- A11Y Responsive Runner Module
- ZenCity: Smart City Complaint & Analytics Platform
- Migrate Module
- db_connection.py
- db.js
- ZenCity — Production Deployment & Operations Runbook
- notificationRoutes.js
- backend_robustness.test.js
- complaintRoutes.js
- Node.js Package Manifest & Dependencies
- Database Backup & Restore Automation
- ThemeContext.jsx
- ZenCity Database Administration: Backup, Restore & Migration Runbook
- dependencies
- Node.js Package Manifest & Dependencies
- academic_acceptance_runner.js
- deployment_and_devops.test.js
- rules
- Restore Module
- auth_and_lifecycle.test.js
- Database Schema Migrations
- Database Schema & Tables
- Devops Audit Runner Module
- ZenCity: Smart City Complaint & Analytics Platform
- verify_ci.js
- phase5_features.test.js
- ZenCity Security Policy & Threat Model
- emailService.js
- Api Integration Runner Module
- Database Schema Migrations
- Database Schema Migrations
- Database Schema Migrations
- Key Changes Implemented
- Generate Seed Module
- Database Schema Migrations
- Database Schema Migrations
- Frontend Component Unit Tests
- ZenCity UI redesign: analysis and plan
- [Unreleased]
- 4. Restoration Procedures
- unit_verification.test.js
- resolution_analysis.py
- mapRoutes.js
- ref_fs
- Contributing to ZenCity
- 3. Database Backup Procedures
- ZenCity Python Data Analytics and Visualization Module
- ref_path
- generate_full_analytics
- vite.config.js
- git-automation.md
- GEMINI.md
- 10. Common Issues & Troubleshooting (FAQ)
- 4. Local Setup Instructions
- complaintController.unit.test.js

## God Nodes (most connected - your core abstractions)
1. `react` - 72 edges
2. `useDocumentTitle()` - 57 edges
3. `Button()` - 55 edges
4. `react-router-dom` - 38 edges
5. `react-icons` - 37 edges
6. `App()` - 32 edges
7. `complaints` - 25 edges
8. `useToast()` - 25 edges
9. `StatusBadge()` - 23 edges
10. `useAuth()` - 23 edges

## Surprising Connections (you probably didn't know these)
- `Authentication & Role-Based Access Control (RBAC)` --references--> `authenticateToken()`  [INFERRED]
  SECURITY.md → backend/middleware/auth.js
- `2. Key Security Architecture Decisions` --references--> `validateProductionConfiguration()`  [INFERRED]
  SECURITY.md → backend/server.js
- `5. Second pass: department lines` --references--> `LaneTrack()`  [INFERRED]
  docs/UI_REDESIGN.md → frontend/src/components/LaneTrack.jsx
- `Key Changes Implemented` --references--> `signToken()`  [INFERRED]
  docs/PRODUCTION_READINESS_PROGRESS.md → backend/config/jwt.js
- `Key Changes Implemented` --references--> `verify_internal_token()`  [INFERRED]
  docs/PRODUCTION_READINESS_PROGRESS.md → data_visualization/api.py

## Import Cycles
- None detected.

## Communities (93 total, 20 thin omitted)

### Community 0 - "react"
Cohesion: 0.05
Nodes (115): Changed, 3. What shipped, What Shipped:, Button(), ComplaintTimeline(), STATUS_LABEL, EmptyState(), ICON_TONE (+107 more)

### Community 1 - "App.jsx"
Cohesion: 0.06
Nodes (42): Key Changes Implemented, Objective, Phase 5 Execution & Hardening Details, AdminAnalyticsDashboard, App(), AssignedComplaints, CategoriesManagement, CitizenDashboard (+34 more)

### Community 2 - "Database Schema & Tables"
Cohesion: 0.11
Nodes (36): categories, complaint_status_history, complaints, departments, feedback, idx_complaints_category_id, idx_complaints_coordinates, idx_complaints_created_at (+28 more)

### Community 3 - "frontend/.eslintrc.json"
Cohesion: 0.09
Nodes (21): jsx, env, browser, es2022, extends, eslint:recommended, parserOptions, ecmaFeatures (+13 more)

### Community 4 - "performance_benchmark_runner.js"
Cohesion: 0.05
Nodes (35): authHeaders, axios, calculatePercentiles(), client, http, httpAgent, jwt, main() (+27 more)

### Community 5 - "security_and_rbac.test.js"
Cohesion: 0.12
Nodes (19): getJwtSecret(), jwt, signToken(), WEAK_DEFAULT_SECRETS, login(), register(), app, validateProductionConfiguration() (+11 more)

### Community 6 - "Express Server Entrypoint"
Cohesion: 0.06
Nodes (27): analyticsController, analyticsRoutes, apiLimiter, authLimiter, authRoutes, categoryRoutes, complaintRoutes, compression (+19 more)

### Community 7 - "main.py"
Cohesion: 0.20
Nodes (7): run_category_analysis(), run_department_analysis(), run_feedback_analysis(), run_resolution_analysis(), run_time_analysis(), run_ward_analysis(), test_safe_ward_name_splitting()

### Community 8 - "test_api_baseline.py"
Cohesion: 0.12
Nodes (25): get_categories(), get_chart(), get_departments(), get_feedback(), get_full_analytics(), get_monthly(), get_resolution(), get_summary() (+17 more)

### Community 9 - "Node.js Package Manifest & Dependencies"
Cohesion: 0.07
Nodes (27): dependencies, bcrypt, compression, cors, dotenv, express, express-rate-limit, helmet (+19 more)

### Community 10 - "disposable_db_lifecycle.test.js"
Cohesion: 0.11
Nodes (16): fs, getPool(), path, { Pool }, runSeed(), SEED_SQL_PATH, path, { Pool } (+8 more)

### Community 11 - "Analytics Controller & CSV Exports"
Cohesion: 0.14
Nodes (22): ALLOWED_CHARTS, BASE_DIR, CHARTS_DIR, db, escapeCsv(), { execFile }, exportComplaintsCSV(), exportData() (+14 more)

### Community 12 - "auth.js"
Cohesion: 0.07
Nodes (36): verifyToken(), resetPassword(), authenticateToken(), authorizeRoles(), db, { isTokenRevoked, isUserSessionRevoked }, { verifyToken }, analyticsController (+28 more)

### Community 13 - "categoryController.js"
Cohesion: 0.14
Nodes (18): cacheStore, get(), invalidate(), set(), cache, createCategory(), db, listCategories() (+10 more)

### Community 14 - "Node.js Package Manifest & Dependencies"
Cohesion: 0.09
Nodes (21): description, name, private, scripts, audit:devops, build:frontend, db:backup, db:restore (+13 more)

### Community 15 - "database_integrity.test.js"
Cohesion: 0.15
Nodes (12): fs, getPool(), path, { Pool }, RESET_SQL_PATH, runReset(), assert, fs (+4 more)

### Community 16 - "new_features.test.js"
Cohesion: 0.22
Nodes (8): { app }, assert, cache, db, { sendStatusUpdateEmail }, { signToken }, test, { VALID_TRANSITIONS }

### Community 17 - "performance_and_scalability.test.js"
Cohesion: 0.10
Nodes (13): app, assert, { test, describe, before, after }, app, assert, fs, { getJwtSecret }, jwt (+5 more)

### Community 18 - "Database Schema & Tables"
Cohesion: 0.22
Nodes (19): categories, complaint_status_history, complaints, departments, feedback, idx_complaints_category_id, idx_complaints_coordinates, idx_complaints_created_at (+11 more)

### Community 19 - "api.py"
Cohesion: 0.13
Nodes (10): get_internal_service_key(), lifespan(), periodic_refresh(), refresh_analytics(), _safe_generate_analytics(), verify_internal_token(), test_production_internal_key_rejection(), test_refresh_analytics_authorized() (+2 more)

### Community 20 - "backend/package.json"
Cohesion: 0.11
Nodes (17): description, devDependencies, axios, eslint, axios, eslint, main, name (+9 more)

### Community 21 - "frontend/package.json"
Cohesion: 0.11
Nodes (17): axios, eslint, name, private, type, version, autoprefixer, eslint-plugin-react (+9 more)

### Community 22 - "authController.js"
Cohesion: 0.09
Nodes (19): bcrypt, db, { isEmailConfigured, sendPasswordResetEmail }, jwt, logout(), {
  revokeToken,
  revokeAllUserSessions,
  createPasswordResetToken,
  consumePasswordResetToken,
}, { signToken, verifyToken }, db (+11 more)

### Community 23 - "Node.js Package Manifest & Dependencies"
Cohesion: 0.14
Nodes (14): devDependencies, autoprefixer, eslint, eslint-plugin-react, eslint-plugin-react-hooks, jsdom, postcss, tailwindcss (+6 more)

### Community 24 - "complaintController.js"
Cohesion: 0.16
Nodes (10): ASSIGNABLE_STATUSES, assignComplaint(), calculateDueDate(), createComplaint(), db, discardUpload(), getComplaintById(), maskCitizenContact() (+2 more)

### Community 25 - "upload.js"
Cohesion: 0.06
Nodes (34): ALLOWED_EXTENSIONS, ALLOWED_MIMETYPES, fs, isValidImageBuffer(), multer, path, storage, upload (+26 more)

### Community 26 - "Database Schema & Tables"
Cohesion: 0.27
Nodes (6): category_statistics, complaint_resolution_statistics, department_performance, monthly_complaint_statistics, overdue_complaints, ward_complaint_summary

### Community 27 - "Database Schema & Tables"
Cohesion: 0.27
Nodes (6): category_statistics, complaint_resolution_statistics, department_performance, monthly_complaint_statistics, overdue_complaints, ward_complaint_summary

### Community 28 - "A11Y Responsive Runner Module"
Cohesion: 0.15
Nodes (11): allFiles, chromePath, { execSync }, frontendSrc, fs, navbarFile, path, ROOT_DIR (+3 more)

### Community 29 - "ZenCity: Smart City Complaint & Analytics Platform"
Cohesion: 0.05
Nodes (38): 1. Citizen Experience (`citizen1@zencity.local` / `password123`), 2. Department Field Officer Experience (`officer.road1@zencity.local` / `password123`), 🎬 3-Minute Demo Walkthrough, 3. Municipal Administrator Experience (`admin@zencity.local` / `password123`), 📸 Demonstration Assets & Artifacts, ZenCity Interactive Demonstration Guide, 1. Executive Summary & Project Abstract, 1. `monthly_complaint_statistics` (+30 more)

### Community 30 - "Migrate Module"
Cohesion: 0.32
Nodes (11): applyMigration(), DEFAULT_MIGRATIONS_DIR, fs, getAppliedMigrations(), getMigrationFiles(), getMigrationStatus(), getPool(), initMigrationTable() (+3 more)

### Community 31 - "db_connection.py"
Cohesion: 0.23
Nodes (5): get_db_url(), get_engine(), load_data_from_db_or_seed(), parse_seed_sql(), test_database_engine_pool_pre_ping()

### Community 32 - "db.js"
Cohesion: 0.11
Nodes (18): checkDatabaseConnection(), databaseGuard(), fs, isMemoryFallbackAllowed(), loadMemorySeed(), localEnvPath, path, { Pool } (+10 more)

### Community 33 - "ZenCity — Production Deployment & Operations Runbook"
Cohesion: 0.07
Nodes (27): 10. Cloud PaaS Deployment Guide (Live Demo Hosting), 1. Architectural Topology, 2. Production Prerequisites & Resource Requirements, 3. Environment & Secrets Configuration, 4. Single-Command Production Deployment, 5. Observability, Health Checks & Monitoring, 6. Circuit Breaker & High-Availability Failover, 7. Database Migrations & Disaster Recovery (+19 more)

### Community 34 - "notificationRoutes.js"
Cohesion: 0.20
Nodes (5): db, { authenticateToken }, express, notificationController, router

### Community 35 - "backend_robustness.test.js"
Cohesion: 0.22
Nodes (8): runAnalyticsVerification(), app, assert, { getJwtSecret }, jwt, { test, describe, before, after }, upload, jsonwebtoken

### Community 36 - "complaintRoutes.js"
Cohesion: 0.33
Nodes (5): { authenticateToken, authorizeRoles }, complaintController, express, router, upload

### Community 37 - "Node.js Package Manifest & Dependencies"
Cohesion: 0.22
Nodes (8): authController, { authenticateToken }, express, passwordResetLimiter, rateLimit, registerLimiter, router, express-rate-limit

### Community 38 - "Database Backup & Restore Automation"
Cohesion: 0.22
Nodes (7): BACKUP_DIR, defaultBackupFile, fs, path, { Pool }, { spawnSync }, timestamp

### Community 39 - "ThemeContext.jsx"
Cohesion: 0.30
Nodes (8): ThemeToggle(), readChartColors(), readStored(), readUrlTheme(), systemPrefersDark(), ThemeContext, ThemeProvider(), useTheme()

### Community 40 - "ZenCity Database Administration: Backup, Restore & Migration Runbook"
Cohesion: 0.22
Nodes (9): 1. Database Architecture Summary, 2.1 Running Versioned Migrations, 2.2 Safe, Idempotent Seeding & Production Guardrails, 2.3 Intentional Environment Reset (Guarded Teardown), 2. Migration System & Safe Seeding, 5. Dockerized Operations (Matching `docker-compose.yml`), 6. Automated Backup Strategy & Retention, 7. Point-In-Time Recovery (PITR) Guidelines (+1 more)

### Community 41 - "dependencies"
Cohesion: 0.18
Nodes (11): dependencies, axios, @fontsource-variable/archivo, @fontsource-variable/public-sans, leaflet, react, react-dom, react-icons (+3 more)

### Community 42 - "Node.js Package Manifest & Dependencies"
Cohesion: 0.22
Nodes (9): scripts, build, dev, lint, lint:fix, preview, test, test:reliability (+1 more)

### Community 43 - "academic_acceptance_runner.js"
Cohesion: 0.31
Nodes (8): apiReq(), assert, check(), fs, getAdminToken(), path, { Pool }, runAcceptance()

### Community 44 - "deployment_and_devops.test.js"
Cohesion: 0.22
Nodes (7): analyticsController, { app }, assert, fs, { getJwtSecret, INSECURE_DEFAULT_SECRET }, path, test

### Community 45 - "rules"
Cohesion: 0.15
Nodes (12): env, es2022, node, extends, eslint:recommended, parserOptions, ecmaVersion, rules (+4 more)

### Community 46 - "Restore Module"
Cohesion: 0.29
Nodes (7): BACKUP_DIR, fs, getLatestBackupFile(), path, performRestore(), { Pool }, { spawnSync }

### Community 47 - "auth_and_lifecycle.test.js"
Cohesion: 0.25
Nodes (8): VALID_TRANSITIONS, parsePort(), startServer(), preloadRevokedTokens(), assert, bcrypt, test, { VALID_TRANSITIONS, calculateDueDate }

### Community 48 - "Database Schema Migrations"
Cohesion: 0.36
Nodes (5): idx_complaints_desc_trgm, idx_complaints_location_trgm, idx_complaints_title_trgm, idx_users_email_trgm, idx_users_name_trgm

### Community 50 - "Devops Audit Runner Module"
Cohesion: 0.25
Nodes (7): composePath, dockerfiles, { execSync }, filesToCheck, fs, path, ROOT_DIR

### Community 51 - "ZenCity: Smart City Complaint & Analytics Platform"
Cohesion: 0.15
Nodes (13): 1. Project Overview & Architecture, 2. Technology Stack, 3. Demo Login Credentials, 4.5. Production Container Deployment (Docker Compose), 5. DBMS Concepts Demonstrated, 6. Explanation of Schema Columns, 7. Python Data Visualizations (`charts/`), 8. Frontend Interface & Dashboards (+5 more)

### Community 52 - "verify_ci.js"
Cohesion: 0.15
Nodes (9): { execSync }, fs, pages, path, fs, path, results, rootDir (+1 more)

### Community 53 - "phase5_features.test.js"
Cohesion: 0.20
Nodes (9): app, assert, db, fs, { getJwtSecret }, jwt, migrate, path (+1 more)

### Community 54 - "ZenCity Security Policy & Threat Model"
Cohesion: 0.17
Nodes (12): 1. Rotating `JWT_SECRET`, 1. Security Model Overview, 2. Key Security Architecture Decisions, 2. Rotating `INTERNAL_SERVICE_KEY`, 3. Rotating `POSTGRES_PASSWORD`, 3. Threat Model & Scope, 4. Secret Rotation Protocol, 5. Vulnerability Disclosure Policy (+4 more)

### Community 55 - "emailService.js"
Cohesion: 0.50
Nodes (7): forgotPassword(), buildPasswordResetHtml(), createTransporter(), isEmailConfigured(), nodemailer, sendPasswordResetEmail(), sendStatusUpdateEmail()

### Community 56 - "Api Integration Runner Module"
Cohesion: 0.47
Nodes (5): assert, req(), results, runAll(), testCase()

### Community 57 - "Database Schema Migrations"
Cohesion: 0.60
Nodes (3): idx_complaints_dept_status, idx_complaints_officer_status, idx_complaints_user_status

### Community 58 - "Database Schema Migrations"
Cohesion: 0.60
Nodes (3): idx_revoked_tokens_expires, idx_revoked_tokens_hash, revoked_tokens

### Community 59 - "Database Schema Migrations"
Cohesion: 0.60
Nodes (3): idx_password_reset_tokens_expires, password_reset_tokens, user_session_revocations

### Community 60 - "Key Changes Implemented"
Cohesion: 0.32
Nodes (6): test_clean_and_prepare_data_empty_dataset(), test_production_fail_closed_db_connection(), mock_broken_engine(), test_production_fallback_allowed_when_flag_enabled(), clean_and_prepare_data(), Key Changes Implemented

### Community 73 - "ZenCity UI redesign: analysis and plan"
Cohesion: 0.13
Nodes (14): 1. Analysis of the current front end, 2. Direction: the complaint register, 4. Build order (as planned), 5. Second pass: department lines, 6. Frontend UI/UX Audit & Comprehensive Upgrade (October 2026), 7. Human-Centered Civic Transformation & Quality Signoff (Production Hardening), Colour (semantic tokens, swapped per theme), Core Architectural Pillars (+6 more)

### Community 74 - "[Unreleased]"
Cohesion: 0.17
Nodes (11): [1.0.0] — 2026-10-09, [1.1.0] — 2026-10-11, Added, Changed, Changelog, CI, Fixed, Fixed (+3 more)

### Community 75 - "4. Restoration Procedures"
Cohesion: 0.40
Nodes (5): 4.1 Dry-Run & Listing Backup Contents, 4.2 Staging Verification Procedure (Zero Production Risk), 4.3 Full Database Restoration, 4.4 Plain-Text SQL Script Restoration, 4. Restoration Procedures

### Community 76 - "unit_verification.test.js"
Cohesion: 0.13
Nodes (13): app, assert, bcrypt, db, { test, describe, before, after }, assert, bcrypt, jwt (+5 more)

### Community 77 - "resolution_analysis.py"
Cohesion: 0.39
Nodes (4): _betacf(), _betainc(), _correlation_p_value(), test_correlation_p_value_helper()

### Community 78 - "mapRoutes.js"
Cohesion: 0.25
Nodes (5): db, { authenticateToken }, express, mapController, router

### Community 79 - "ref_fs"
Cohesion: 0.29
Nodes (5): axios, CHARTS_DIR, EXPECTED_CHARTS, fs, path

### Community 81 - "Contributing to ZenCity"
Cohesion: 0.29
Nodes (6): Code Style, Commit Messages, Contributing to ZenCity, Development Setup, Pull Request Checklist, Testing

### Community 83 - "3. Database Backup Procedures"
Cohesion: 0.33
Nodes (6): 3.1 Custom Compressed Format (`.dump` - Recommended), 3.2 Plain-Text SQL Script Format (`.sql`), 3.3 Schema-Only Backup, 3.4 Data-Only Backup, 3.5 Specific Table Backup (Audit & Compliance), 3. Database Backup Procedures

### Community 85 - "ZenCity Python Data Analytics and Visualization Module"
Cohesion: 0.40
Nodes (4): Architecture Flow, Generated Visualizations (`charts/`), Local Execution, ZenCity Python Data Analytics and Visualization Module

### Community 86 - "ref_path"
Cohesion: 0.18
Nodes (7): backendMigratePath, migrate, path, path, results, rootDir, { spawnSync }

### Community 95 - "10. Common Issues & Troubleshooting (FAQ)"
Cohesion: 0.33
Nodes (6): 10. Common Issues & Troubleshooting (FAQ), 1. Leaflet map appears blank or tiles fail to render, 2. Python analytics charts show "Service Unavailable" or toggle shows fallback, 3. Port 8000 or Port 5000 is already in use, 4. Password reset emails are not being delivered, 5. Where can I inspect and test the REST API?

### Community 96 - "4. Local Setup Instructions"
Cohesion: 0.40
Nodes (5): 4. Local Setup Instructions, Step 1: Database Setup (PostgreSQL), Step 2: Backend Setup (Express.js), Step 3: Python Analytics & Visualization Module, Step 4: Frontend Setup (React + Vite)

## Knowledge Gaps
- **17 isolated node(s):** `eslint:recommended`, `swagger-jsdoc`, `axios`, `eslint`, `eslint:recommended` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 668 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `validateProductionConfiguration()` connect `security_and_rbac.test.js` to `ZenCity Security Policy & Threat Model`, `Analytics Controller & CSV Exports`, `Express Server Entrypoint`, `auth_and_lifecycle.test.js`?**
  _High betweenness centrality (0.173) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `Button()` (e.g. with `Changed` and `3. What shipped`) actually correct?**
  _`Button()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `eslint:recommended`, `swagger-jsdoc`, `axios` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.05267092174113047 - nodes in this community are weakly interconnected._
- **Why does `ZenCity Smart City Complaint & Analytics Platform` connect `upload.js` to `App.jsx`, `security_and_rbac.test.js`, `auth.js`, `ZenCity: Smart City Complaint & Analytics Platform`?**
  _High betweenness centrality (0.129) - this node is a cross-community bridge._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06493506493506493 - nodes in this community are weakly interconnected._
- **Why does `Key Changes Implemented` connect `security_and_rbac.test.js` to `api.py`?**
  _High betweenness centrality (0.111) - this node is a cross-community bridge._
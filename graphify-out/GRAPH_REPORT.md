# Graph Report - Zencity-main  (2026-10-19)

## Corpus Check
- 247 files · ~324,218 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 16 file(s) not represented in the graph (top: (none) 10, .example 4, .conf 1)

## Summary
- 1875 nodes · 3886 edges · 126 communities (101 shown, 25 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 171 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `aae6fbb0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Button
- App.jsx
- schema.sql
- frontend/.eslintrc.json
- performance_benchmark_runner.js
- new_features.test.js
- server.js
- test_analysis_modules.py
- test_api_baseline.py
- dependencies
- disposable_db_lifecycle.test.js
- analyticsController.js
- auth.js
- categoryController.js
- scripts
- database_integrity.test.js
- adminSchemas.js
- ref_node_assert
- Database Schema & Tables
- GenerationInProgress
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
- clean_and_prepare_data
- db.js
- ZenCity — Production Deployment & Operations Runbook
- scheduler.js
- api.js
- complaintRoutes.js
- authRoutes.js
- Database Backup & Restore Automation
- ThemeContext.jsx
- ZenCity Database Administration: Backup, Restore & Migration Runbook
- dependencies
- scripts
- ref_fs
- deployment_and_devops.test.js
- rules
- Restore Module
- test_predictive_model.py
- Database Schema Migrations
- Database Schema & Tables
- Devops Audit Runner Module
- ZenCity: Smart City Complaint & Analytics Platform
- verify_ci.js
- jwt.js
- ZenCity Security Policy & Threat Model
- helpers.js
- Api Integration Runner Module
- Database Schema Migrations
- Database Schema Migrations
- Database Schema Migrations
- OfficerDashboard.jsx
- Generate Seed Module
- Database Schema Migrations
- Database Schema Migrations
- Frontend Component Unit Tests
- ZenCity UI redesign: analysis and plan
- AppLayout.jsx
- CityComplaintMap.jsx
- unit_verification.test.js
- _correlation_p_value
- notificationRoutes.js
- analytics_verification_runner.js
- react
- Contributing to ZenCity
- complaintService.js
- 3. Database Backup Procedures
- TrackComplaint.jsx
- ZenCity Python Data Analytics and Visualization Module
- ref_child_process
- forbidden
- ZenCity — Improvement Roadmap Implementation Prompt
- complaintRepository.js
- vite.config.js
- git-automation.md
- GEMINI.md
- 10. Common Issues & Troubleshooting (FAQ)
- 4. Local Setup Instructions
- phase6_photos.test.js
- ZenCity Smart City Complaint & Analytics Platform
- phase1_fixes.test.js
- scripts
- security_idor.test.js
- integration_workflows.test.js
- Query Performance Notes
- storage.js
- AdminAnalyticsDashboard.jsx
- feedbackRoutes.js
- mapController.js
- categoryRoutes.js
- userRoutes.js
- wardRoutes.js
- performance_and_scalability.test.js
- 4. Single-Command Production Deployment
- validateProductionConfiguration
- 014_materialized_views_strategy.sql
- document.test.js
- handleHealthCheck
- ref_path
- 013_user_recent_indexes.sql
- 10. Cloud PaaS Deployment Guide (Live Demo Hosting)
- withTransaction.js
- idx_complaints_tracking_code
- Phase 9 Execution & Handening Details
- Key Changes Implemented

## God Nodes (most connected - your core abstractions)
1. `react` - 82 edges
2. `Button()` - 58 edges
3. `useDocumentTitle()` - 57 edges
4. `react-router-dom` - 45 edges
5. `react-icons` - 38 edges
6. `App()` - 33 edges
7. `useToast()` - 30 edges
8. `complaints` - 27 edges
9. `useAuth()` - 26 edges
10. `vitest` - 25 edges

## Surprising Connections (you probably didn't know these)
- `1.1 Expired/invalid session leaves the UI stuck` --references--> `verifyToken()`  [INFERRED]
  docs/IMPROVEMENT_ROADMAP_PROMPT.md → backend/config/jwt.js
- `Authentication & Role-Based Access Control (RBAC)` --references--> `authenticateToken()`  [INFERRED]
  SECURITY.md → backend/middleware/auth.js
- `2.4 Single officer-visibility rule` --references--> `maskCitizenContact()`  [INFERRED]
  docs/IMPROVEMENT_ROADMAP_PROMPT.md → backend/services/complaintScope.js
- `5. Second pass: department lines` --references--> `LaneTrack()`  [INFERRED]
  docs/UI_REDESIGN.md → frontend/src/components/LaneTrack.jsx
- `2.1 Remove the in-memory fallback database` --references--> `databaseGuard()`  [INFERRED]
  docs/IMPROVEMENT_ROADMAP_PROMPT.md → backend/config/db.js

## Import Cycles
- None detected.

## Communities (126 total, 25 thin omitted)

### Community 0 - "Button"
Cohesion: 0.21
Nodes (21): What Shipped:, Button(), LoadingSkeleton(), useToast(), useDocumentTitle(), DepartmentsManagement(), downloadBlob(), ReportsPage() (+13 more)

### Community 1 - "App.jsx"
Cohesion: 0.12
Nodes (30): AdminAnalyticsDashboard, App(), AssignedComplaints, CategoriesManagement, CitizenDashboard, CityComplaintMap, ComplaintDetails, ComplaintManagement (+22 more)

### Community 2 - "schema.sql"
Cohesion: 0.11
Nodes (39): categories, complaint_status_history, complaints, departments, feedback, idx_complaints_category_id, idx_complaints_coordinates, idx_complaints_created_at (+31 more)

### Community 3 - "frontend/.eslintrc.json"
Cohesion: 0.09
Nodes (21): jsx, env, browser, es2022, extends, eslint:recommended, parserOptions, ecmaFeatures (+13 more)

### Community 4 - "performance_benchmark_runner.js"
Cohesion: 0.06
Nodes (32): authHeaders, axios, calculatePercentiles(), client, http, httpAgent, jwt, main() (+24 more)

### Community 5 - "new_features.test.js"
Cohesion: 0.10
Nodes (20): signToken(), login(), register(), { app }, assert, cache, db, makeToken() (+12 more)

### Community 6 - "server.js"
Cohesion: 0.06
Nodes (35): stopScheduler(), analyticsController, analyticsRoutes, apiLimiter, authLimiter, authRoutes, categoryRoutes, complaintRoutes (+27 more)

### Community 7 - "test_analysis_modules.py"
Cohesion: 0.13
Nodes (19): run_category_analysis(), run_department_analysis(), run_feedback_analysis(), run_resolution_analysis(), run_time_analysis(), run_ward_analysis(), generate_full_analytics(), _generate_full_analytics() (+11 more)

### Community 8 - "test_api_baseline.py"
Cohesion: 0.08
Nodes (36): get_categories(), get_chart(), get_departments(), get_feedback(), get_full_analytics(), get_internal_service_key(), get_monthly(), get_resolution() (+28 more)

### Community 9 - "dependencies"
Cohesion: 0.12
Nodes (17): dependencies, @aws-sdk/client-s3, @aws-sdk/s3-request-presigner, bcrypt, compression, cors, dotenv, express (+9 more)

### Community 10 - "disposable_db_lifecycle.test.js"
Cohesion: 0.11
Nodes (16): fs, getPool(), path, { Pool }, runSeed(), SEED_SQL_PATH, path, { Pool } (+8 more)

### Community 11 - "analyticsController.js"
Cohesion: 0.16
Nodes (16): ALLOWED_CHARTS, BASE_DIR, CHARTS_DIR, db, escapeCsv(), exportData(), fs, getChartImage() (+8 more)

### Community 12 - "auth.js"
Cohesion: 0.12
Nodes (18): authCache, authenticateToken(), authorizeRoles(), db, { isTokenRevoked, isUserSessionRevoked }, { verifyToken }, analyticsController, { authenticateToken, authorizeRoles } (+10 more)

### Community 13 - "categoryController.js"
Cohesion: 0.14
Nodes (20): cacheStore, get(), invalidate(), set(), cache, createCategory(), db, duplicateName() (+12 more)

### Community 14 - "scripts"
Cohesion: 0.08
Nodes (23): description, name, private, scripts, audit:devops, build:frontend, db:backup, db:restore (+15 more)

### Community 15 - "database_integrity.test.js"
Cohesion: 0.15
Nodes (12): fs, getPool(), path, { Pool }, RESET_SQL_PATH, runReset(), assert, fs (+4 more)

### Community 16 - "adminSchemas.js"
Cohesion: 0.06
Nodes (54): CATEGORY_GROUP, CATEGORY_NAME, categoryIdParams, coordinate(), createCategoryBody, createDepartmentBody, createFeedbackBody, createWardBody (+46 more)

### Community 17 - "ref_node_assert"
Cohesion: 0.10
Nodes (19): app, app, assert, { test, describe, before, after }, { app }, assert, storage, test (+11 more)

### Community 18 - "Database Schema & Tables"
Cohesion: 0.22
Nodes (19): categories, complaint_status_history, complaints, departments, feedback, idx_complaints_category_id, idx_complaints_coordinates, idx_complaints_created_at (+11 more)

### Community 19 - "GenerationInProgress"
Cohesion: 0.29
Nodes (4): lifespan(), periodic_refresh(), _safe_generate_analytics(), GenerationInProgress

### Community 20 - "backend/package.json"
Cohesion: 0.10
Nodes (20): description, devDependencies, axios, eslint, axios, eslint, jsonwebtoken, main (+12 more)

### Community 21 - "frontend/package.json"
Cohesion: 0.11
Nodes (18): axios, eslint, name, private, type, version, autoprefixer, eslint-plugin-react (+10 more)

### Community 22 - "authController.js"
Cohesion: 0.05
Nodes (56): authCache, bcrypt, changePassword(), db, DUMMY_PASSWORD_HASH, forgotPassword(), getMe(), { isEmailConfigured, sendPasswordResetEmail } (+48 more)

### Community 23 - "Node.js Package Manifest & Dependencies"
Cohesion: 0.14
Nodes (14): devDependencies, autoprefixer, eslint, eslint-plugin-react, eslint-plugin-react-hooks, jsdom, postcss, tailwindcss (+6 more)

### Community 24 - "complaintController.js"
Cohesion: 0.14
Nodes (15): assignComplaint(), createComplaint(), { discardUpload }, disputeComplaint(), getComplaintPhoto(), getPublicDocket(), getResolutionEstimate(), { getStorage } (+7 more)

### Community 25 - "upload.js"
Cohesion: 0.12
Nodes (16): ALLOWED_EXTENSIONS, ALLOWED_MIMETYPES, crypto, fs, isValidImageBuffer(), multer, os, path (+8 more)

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

### Community 31 - "clean_and_prepare_data"
Cohesion: 0.20
Nodes (7): get_db_url(), get_engine(), test_clean_and_prepare_data_empty_dataset(), test_database_engine_pool_pre_ping(), test_safe_ward_name_splitting(), clean_and_prepare_data(), Key Changes Implemented

### Community 32 - "db.js"
Cohesion: 0.14
Nodes (13): checkDatabaseConnection(), databaseGuard(), fs, localEnvPath, path, { Pool }, rawDbPort, { app } (+5 more)

### Community 33 - "ZenCity — Production Deployment & Operations Runbook"
Cohesion: 0.12
Nodes (16): 1. Architectural Topology, 2. Production Prerequisites & Resource Requirements, 3. Environment & Secrets Configuration, 5. Observability, Health Checks & Monitoring, 6. Circuit Breaker & High-Availability Failover, 7. Database Migrations & Disaster Recovery, 8. Graceful Shutdown & Zero-Downtime Upgrades, 9. Production Security Hardening Checklist (+8 more)

### Community 34 - "scheduler.js"
Cohesion: 0.08
Nodes (19): db, eventBus, db, LOCKS, logger, runExclusive(), runSlaEscalation(), runTokenCleanup() (+11 more)

### Community 35 - "api.js"
Cohesion: 0.09
Nodes (30): LogoMark(), ProtectedRoute(), Toast(), TOAST_VARIANTS, AuthContext, AuthProvider(), useAuth(), NotificationContext (+22 more)

### Community 36 - "complaintRoutes.js"
Cohesion: 0.20
Nodes (9): asyncHandler, { authenticateToken, authorizeRoles }, byId, complaintController, express, router, schemas, upload (+1 more)

### Community 37 - "authRoutes.js"
Cohesion: 0.17
Nodes (11): asyncHandler, authController, { authenticateToken }, express, passwordResetLimiter, rateLimit, registerLimiter, router (+3 more)

### Community 38 - "Database Backup & Restore Automation"
Cohesion: 0.22
Nodes (7): BACKUP_DIR, defaultBackupFile, fs, path, { Pool }, { spawnSync }, timestamp

### Community 39 - "ThemeContext.jsx"
Cohesion: 0.30
Nodes (8): ThemeToggle(), readChartColors(), readStored(), readUrlTheme(), systemPrefersDark(), ThemeContext, ThemeProvider(), useTheme()

### Community 40 - "ZenCity Database Administration: Backup, Restore & Migration Runbook"
Cohesion: 0.14
Nodes (14): 1. Database Architecture Summary, 2.1 Running Versioned Migrations, 2.2 Safe, Idempotent Seeding & Production Guardrails, 2.3 Intentional Environment Reset (Guarded Teardown), 2. Migration System & Safe Seeding, 4.1 Dry-Run & Listing Backup Contents, 4.2 Staging Verification Procedure (Zero Production Risk), 4.3 Full Database Restoration (+6 more)

### Community 41 - "dependencies"
Cohesion: 0.17
Nodes (12): dependencies, axios, @fontsource-variable/archivo, @fontsource-variable/public-sans, leaflet, react, react-dom, react-icons (+4 more)

### Community 42 - "scripts"
Cohesion: 0.25
Nodes (8): scripts, build, dev, lint, lint:fix, preview, test, test:watch

### Community 43 - "ref_fs"
Cohesion: 0.27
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

### Community 47 - "test_predictive_model.py"
Cohesion: 0.09
Nodes (18): get_predictor(), predict_resolution_time(), prepare_training_features(), ResolutionPredictor, train_resolution_model(), predict_resolution_endpoint(), predict_resolution_query(), PredictionRequest (+10 more)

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
Cohesion: 0.29
Nodes (5): fs, path, results, rootDir, { spawnSync }

### Community 53 - "jwt.js"
Cohesion: 0.08
Nodes (25): getJwtSecret(), jwt, verifyToken(), WEAK_DEFAULT_SECRETS, runAnalyticsVerification(), app, assert, { getJwtSecret } (+17 more)

### Community 54 - "ZenCity Security Policy & Threat Model"
Cohesion: 0.18
Nodes (11): 1. Rotating `JWT_SECRET`, 1. Security Model Overview, 2. Rotating `INTERNAL_SERVICE_KEY`, 3. Rotating `POSTGRES_PASSWORD`, 3. Threat Model & Scope, 4. Secret Rotation Protocol, 5. Vulnerability Disclosure Policy, Authentication & Role-Based Access Control (RBAC) (+3 more)

### Community 55 - "helpers.js"
Cohesion: 0.09
Nodes (30): description, devDependencies, jsonwebtoken, @playwright/test, jsonwebtoken, name, private, scripts (+22 more)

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

### Community 60 - "OfficerDashboard.jsx"
Cohesion: 0.19
Nodes (21): 3. What shipped, EmptyState(), KpiCard(), PRIORITY, PriorityBadge(), AdminDashboardSkeleton(), Bone(), CitizenDashboardSkeleton() (+13 more)

### Community 73 - "ZenCity UI redesign: analysis and plan"
Cohesion: 0.13
Nodes (14): 1. Analysis of the current front end, 2. Direction: the complaint register, 4. Build order (as planned), 5. Second pass: department lines, 6. Frontend UI/UX Audit & Comprehensive Upgrade (October 2026), 7. Human-Centered Civic Transformation & Quality Signoff (Production Hardening), Colour (semantic tokens, swapped per theme), Core Architectural Pillars (+6 more)

### Community 74 - "AppLayout.jsx"
Cohesion: 0.06
Nodes (27): [1.0.0] — 2026-10-09, [1.1.0] — 2026-10-11, Added, Added & Fixed (Improvement roadmap, Phase 3), Changed, Changed, Changed (Improvement roadmap, Phase 2), Changelog (+19 more)

### Community 75 - "CityComplaintMap.jsx"
Cohesion: 0.15
Nodes (24): getMapDefaultCenter(), getMapDefaultZoom(), CityComplaintMap(), ClusteredComplaintMarkers(), FitOnce(), FocusOn(), MapViewportWatcher(), PRIORITY_RANK (+16 more)

### Community 76 - "unit_verification.test.js"
Cohesion: 0.14
Nodes (11): assert, bcrypt, test, { VALID_TRANSITIONS, calculateDueDate }, assert, bcrypt, jwt, { signToken, verifyToken, getJwtSecret, INSECURE_DEFAULT_SECRET } (+3 more)

### Community 77 - "_correlation_p_value"
Cohesion: 0.33
Nodes (4): _betacf(), _betainc(), _correlation_p_value(), test_correlation_p_value_helper()

### Community 78 - "notificationRoutes.js"
Cohesion: 0.13
Nodes (13): asyncHandler, { authenticateToken }, express, mapController, router, asyncHandler, { authenticateToken }, express (+5 more)

### Community 79 - "analytics_verification_runner.js"
Cohesion: 0.20
Nodes (8): axios, CHARTS_DIR, EXPECTED_CHARTS, fs, path, axios, jwt, runSecurityAudit()

### Community 80 - "react"
Cohesion: 0.15
Nodes (16): ComplaintPhoto(), ICON_TONE, Modal(), TrackingCodeShare(), CategoriesManagement(), ComplaintDetails(), complaintsApi, departmentsApi (+8 more)

### Community 81 - "Contributing to ZenCity"
Cohesion: 0.29
Nodes (6): Code Style, Commit Messages, Contributing to ZenCity, Development Setup, Pull Request Checklist, Testing

### Community 82 - "complaintService.js"
Cohesion: 0.11
Nodes (23): canView(), maskCitizenContact(), ADMIN_OVERRIDE_TRANSITIONS, ASSIGNABLE_STATUSES, calculateDueDate(), { canView, maskCitizenContact }, checkStatusTransition(), getComplaint() (+15 more)

### Community 83 - "3. Database Backup Procedures"
Cohesion: 0.33
Nodes (6): 3.1 Custom Compressed Format (`.dump` - Recommended), 3.2 Plain-Text SQL Script Format (`.sql`), 3.3 Schema-Only Backup, 3.4 Data-Only Backup, 3.5 Specific Table Backup (Audit & Compliance), 3. Database Backup Procedures

### Community 84 - "TrackComplaint.jsx"
Cohesion: 0.18
Nodes (15): ComplaintTimeline(), STATUS_LABEL, LANE_STAGES, laneProgress(), LaneTrack(), PublicDocket(), TrackComplaint(), LandingPage() (+7 more)

### Community 85 - "ZenCity Python Data Analytics and Visualization Module"
Cohesion: 0.40
Nodes (4): Architecture Flow, Generated Visualizations (`charts/`), Local Execution, ZenCity Python Data Analytics and Visualization Module

### Community 86 - "ref_child_process"
Cohesion: 0.17
Nodes (8): { execSync }, fs, pages, path, path, results, rootDir, { spawnSync }

### Community 87 - "forbidden"
Cohesion: 0.24
Nodes (18): createFeedback(), { forbidden, notFound, badRequest, conflict }, withTransaction, assignComplaint(), createComplaint(), disputeComplaint(), editComplaint(), emailCitizen() (+10 more)

### Community 88 - "ZenCity — Improvement Roadmap Implementation Prompt"
Cohesion: 0.10
Nodes (19): getAllowedOrigins(), 1.1 Expired/invalid session leaves the UI stuck, 1.2 Public complaint docket is enumerable and over-exposed, 1.3 "Production" Docker Compose seeds demo accounts (`password123` admin), 1.4 Render blueprint is not functional as written, 1.5 CI backend job fails under its own environment, 1.6 Complaint lifecycle integrity, DEFINITION OF DONE (whole roadmap) (+11 more)

### Community 90 - "complaintRepository.js"
Cohesion: 0.17
Nodes (14): activeAdminIds(), addHistory(), { addScopeCondition }, categoryDepartment(), db, eventBus, exists(), findUser() (+6 more)

### Community 95 - "10. Common Issues & Troubleshooting (FAQ)"
Cohesion: 0.33
Nodes (6): 10. Common Issues & Troubleshooting (FAQ), 1. Leaflet map appears blank or tiles fail to render, 2. Python analytics charts show "Service Unavailable" or toggle shows fallback, 3. Port 8000 or Port 5000 is already in use, 4. Password reset emails are not being delivered, 5. Where can I inspect and test the REST API?

### Community 96 - "4. Local Setup Instructions"
Cohesion: 0.40
Nodes (5): 4. Local Setup Instructions, Step 1: Database Setup (PostgreSQL), Step 2: Backend Setup (Express.js), Step 3: Python Analytics & Visualization Module, Step 4: Frontend Setup (React + Vite)

### Community 97 - "phase6_photos.test.js"
Cohesion: 0.12
Nodes (14): { app }, assert, db, fs, os, path, PNG, test (+6 more)

### Community 98 - "ZenCity Smart City Complaint & Analytics Platform"
Cohesion: 0.12
Nodes (17): Key Changes Implemented, Key Changes Implemented, Objective, Objective, Objective, Objective, Phase 5 Execution & Hardening Details, Phase 6 Execution & Hardening Details (+9 more)

### Community 99 - "phase1_fixes.test.js"
Cohesion: 0.13
Nodes (8): ADMIN, { app }, assert, { checkStatusTransition, nextResolvedAt }, db, { readAdminInput }, { signToken }, test

### Community 100 - "scripts"
Cohesion: 0.14
Nodes (14): scripts, create-admin, db:backup, db:reset, db:restore, dev, lint, lint:fix (+6 more)

### Community 101 - "security_idor.test.js"
Cohesion: 0.14
Nodes (11): assert, crypto, db, { test, describe, before, after }, tokenService, { app }, assert, crypto (+3 more)

### Community 102 - "integration_workflows.test.js"
Cohesion: 0.17
Nodes (11): bcrypt, createAdmin(), path, { Pool }, readAdminInput(), app, assert, bcrypt (+3 more)

### Community 103 - "Query Performance Notes"
Cohesion: 0.17
Nodes (11): 1. Scaling Bottlenecks at High Volume, 2. Zero-Locking Non-Blocking Refresh Strategy, 3. Benchmark Comparison (500,000 Rows), 4. Automated Refresh Scheduling, Auth lookup cache, Dataset, Hot queries at ~100k complaints, Index change: migration 013 (+3 more)

### Community 104 - "storage.js"
Cohesion: 0.24
Nodes (8): getComplaintPhoto(), removeStoredPhoto(), CONTENT_TYPES, fs, getStorage(), localDriver(), path, toKey()

### Community 105 - "AdminAnalyticsDashboard.jsx"
Cohesion: 0.35
Nodes (7): AdminAnalyticsDashboard(), formatHours(), AnalyticsKpiGrid(), Figure(), ChartPanel(), analyticsApi, formatDateTime()

### Community 106 - "feedbackRoutes.js"
Cohesion: 0.20
Nodes (8): { discardUpload }, asyncHandler, { authenticateToken }, express, feedbackController, router, schemas, validate

### Community 107 - "mapController.js"
Cohesion: 0.28
Nodes (8): { addScopeCondition }, ALLOWED_PRIORITIES, ALLOWED_STATUSES, db, getMapComplaints(), positiveIntOrNull(), list(), addScopeCondition()

### Community 108 - "categoryRoutes.js"
Cohesion: 0.22
Nodes (8): asyncHandler, { authenticateToken, authorizeRoles }, byId, categoryController, express, router, schemas, validate

### Community 109 - "userRoutes.js"
Cohesion: 0.22
Nodes (8): asyncHandler, { authenticateToken, authorizeRoles }, express, router, schemas, updateUser, userController, validate

### Community 110 - "wardRoutes.js"
Cohesion: 0.25
Nodes (7): asyncHandler, { authenticateToken, authorizeRoles }, express, router, schemas, validate, wardController

### Community 111 - "performance_and_scalability.test.js"
Cohesion: 0.25
Nodes (7): app, assert, fs, { getJwtSecret }, jwt, path, { test, describe, before, after }

### Community 112 - "4. Single-Command Production Deployment"
Cohesion: 0.25
Nodes (8): 4. Single-Command Production Deployment, Local Development / Debugging Port Access, Outbound Email Provider & Password Reset Policy, Safe Credential Rotation Checklist, Step 1: Clone and Configure Secrets, Step 2: Build and Launch Containers, Step 3: Verify Container Health Status, Step 4: Create the First Administrator

### Community 113 - "validateProductionConfiguration"
Cohesion: 0.29
Nodes (7): invalidateAnalyticsCache(), refreshAnalytics(), validateProductionConfiguration(), Key Changes Implemented, Objective, Phase 1 Execution & Hardening Details, 2. Key Security Architecture Decisions

### Community 116 - "handleHealthCheck"
Cohesion: 0.40
Nodes (5): getDownstreamStatus(), handleHealthCheck(), Key Changes Implemented, Objective, Phase 3 Execution & Hardening Details

### Community 117 - "ref_path"
Cohesion: 0.40
Nodes (3): backendMigratePath, migrate, path

### Community 119 - "10. Cloud PaaS Deployment Guide (Live Demo Hosting)"
Cohesion: 0.50
Nodes (4): 10. Cloud PaaS Deployment Guide (Live Demo Hosting), Option A: Render (Zero-Config Blueprint), Option B: Railway, Option C: Fly.io

### Community 122 - "Phase 9 Execution & Handening Details"
Cohesion: 0.67
Nodes (3): Key Changes & Deliverables Implemented, Objective, Phase 9 Execution & Handening Details

### Community 123 - "Key Changes Implemented"
Cohesion: 0.67
Nodes (3): Key Changes Implemented, Objective, Phase 2 Execution & Hardening Details

## Knowledge Gaps
- **18 isolated node(s):** `eslint:recommended`, `jsonwebtoken`, `axios`, `eslint`, `jsonwebtoken` (+13 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 930 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **25 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `validateProductionConfiguration()` connect `validateProductionConfiguration` to `new_features.test.js`, `analyticsController.js`, `jwt.js`, `server.js`?**
  _High betweenness centrality (0.159) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `Button()` (e.g. with `Changed` and `3. What shipped`) actually correct?**
  _`Button()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `eslint:recommended`, `jsonwebtoken`, `axios` to the rest of the system?**
  _18 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `App.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.12096774193548387 - nodes in this community are weakly interconnected._
- **Why does `error()` connect `scheduler.js` to `api.js`?**
  _High betweenness centrality (0.140) - this node is a cross-community bridge._
- **Should `schema.sql` be split into smaller, more focused modules?**
  _Cohesion score 0.10512820512820513 - nodes in this community are weakly interconnected._
- **Why does `Key Changes Implemented` connect `validateProductionConfiguration` to `test_api_baseline.py`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
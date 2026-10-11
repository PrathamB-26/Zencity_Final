# ZenCity Smart City Complaint & Analytics Platform
## Production-Readiness Progress Tracker

**Document Created:** October 11, 2026  
**Project:** ZenCity (Academic DBMS & Data Visualization Capstone)  
**Methodology:** Incremental, evidence-based hardening with strict phase gating.

---

### Phase Roadmap & Status

| Phase | Description | Status | Verification & Evidence |
| :--- | :--- | :--- | :--- |
| **Preflight** | Baseline environment discovery, stack auditing, tool inventory | **COMPLETED** | Node v24.19.0, npm 11.17.0, Python 3.13.15, Docker 29.8.1; unversioned workspace noted |
| **Phase 1** | Secret Hygiene, Secure Configuration, and Service Exposure | **COMPLETED** | Compose network isolation, fail-closed production guards, timing-safe auth on analytics, 204 tests passing |
| **Phase 2** | Authentication, Authorization, Account Lifecycle, Password Reset | **COMPLETED** | Live account verification, role synchronization, single-use reset tokens, session invalidation, logout revocation, 212 tests passing |
| **Phase 3** | PostgreSQL Integrity, Migrations, Transactions, and Durable Data | **COMPLETED** | Fail-closed in prod, disposable DB lifecycle verified, 8 tables + 6 views tested from scratch, 224 unified tests passing |
| **Phase 4** | API Contract, Input Validation, Upload Safety, Backend Resilience | **COMPLETED** | Magic-byte upload inspection, 1MB payload ceilings, input bounds & sanitization, degraded analytics headers, 233 unified tests passing |
| **Phase 5** | Frontend Reliability, Responsive UI, Accessibility, User Flows | **COMPLETED** | React ErrorBoundary, offline resilience banner, 100% table overflow responsiveness, ARIA error alerts, 239 unified tests passing |
| **Phase 6** | Analytics Correctness, Data Quality, Python Service Reliability | **COMPLETED** | SQLAlchemy pool_pre_ping, production fail-closed database guards, safe ward name delimiters, empty dataset handling, headless Agg backend, 245 unified tests passing |
| **Phase 7** | Sustainable Test Coverage and CI Reliability | **COMPLETED** | Automated GitHub Actions CI workflow, PostgreSQL service container, verify_ci.js pre-commit runner, 5/5 stages passing |
| **Phase 8** | Containers, Deployment, Recovery, Observability, Documentation | **COMPLETED** | Resource limits, container log rotation, automated backup/restore scripts, DevOps audit passing |
| **Phase 9** | Final Acceptance, Academic Demonstration, and Handover | **COMPLETED** | 31/31 academic acceptance checks passed, 3NF schema, 6 views, 7 queries, 8 charts, Citizen/Officer/Admin lifecycle verified |

---

## Preflight Audit Summary

1. **Version Control & Working Tree:**
   - Git CLI not found in PATH; workspace is an unversioned project directory (`d:\Data Visulalization Project\Zencity-main`).
   - All file modifications are tracked deterministically in documentation with zero destructive operations.
2. **Runtime Tooling:**
   - **Node.js:** v24.19.0
   - **npm:** 11.17.0 (invoked via `npm.cmd` on Windows due to PowerShell execution policy)
   - **Python:** 3.13.15 in `data_visualization/.venv` (FastAPI, Pandas, Matplotlib, Seaborn, SQLAlchemy, Psycopg)
   - **Docker:** Engine v29.8.1, Compose v2.40.3-desktop.1
   - **PostgreSQL:** Active local instance on port 5432 (`zencity_db`), populated with schema, migrations, views, and seed data.
3. **Baseline Test Results:**
   - All existing suites passing prior to modifications (`run_all_tests.js`, `devops_audit_runner.js`, `security_audit_runner.js`).

---

## Phase 1 Execution & Hardening Details

### Objective
Eliminate unsafe deployment defaults, eliminate unauthenticated internal service exposure, enforce strict network boundaries, protect secrets from leakage, and ensure production fails closed when required secrets are missing or weak.

### Key Changes Implemented
1. **Docker Compose Network Isolation:** Removed public host port mappings for internal data services (PostgreSQL `5432:5432`, Analytics `8000:8000`). Only private `zencity-network` routing permitted.
2. **Mandatory Production Secrets & Fail-Closed Compose Defaults:** Enforced Compose variable validation (`${VARIABLE:?error}`).
3. **Opt-In Development & Production Overrides:** Created `docker-compose.dev.yml` (localhost-only `127.0.0.1` port bindings) and `docker-compose.prod.yml`.
4. **Ignore Rules Hardened:** Updated root and service `.gitignore` and `.dockerignore` files for comprehensive exclusions.
5. **Backend JWT Secret Hardening:** Implemented `WEAK_DEFAULT_SECRETS` blacklist rejecting defaults and keys < 32 characters in production.
6. **Backend-to-Analytics Outbound Auth:** Added `X-Internal-Token` header to Axios requests and hardened key verification.
7. **Production Startup Verification Guard:** Implemented `validateProductionConfiguration()` in `server.js`.
8. **Python Analytics Endpoint Security:** Enforced timing-safe `verify_internal_token` using `secrets.compare_digest` across all internal routes; removed public static chart mount.

---

## Phase 2 Execution & Hardening Details

### Objective
Enforce strict identity and role boundaries, eliminate session persistence across account deactivation or role changes, make password reset truthful and single-use, invalidate stale sessions upon password reset, add explicit logout token revocation, and guard authentication against abuse.

### Key Changes Implemented

1. **Live Account Status & Authoritative Role Verification in Auth Middleware:**
   - **File:** `backend/middleware/auth.js`
   - **Change:** Updated `authenticateToken` to query the live account record from PostgreSQL (or memory fallback) upon verifying JWT signature.
     - If the account is deactivated (`is_active === false`), immediately returns `HTTP 403 Forbidden` (`Account is deactivated. Contact municipality administration.`).
     - If the account is deleted or not found, immediately returns `HTTP 401 Unauthorized`.
     - Synchronizes `req.user.role` and `req.user.departmentId` with the authoritative database record, preventing privileges from surviving administrative demotion or role updates.

2. **Session Revocation & Millisecond-Precision Invalidation Service:**
   - **Files:** `backend/services/tokenService.js`, `backend/config/jwt.js`
   - **Change:**
     - Created `tokenService.js` to manage an in-memory blacklist of revoked tokens and user session invalidation timestamps (`userRevocationTimestamps`).
     - Added `authTime` with millisecond precision to JWT payload in `signToken` to allow instant, sub-second session invalidation upon password reset or administrative lockout.
     - Implemented `isTokenRevoked(token)` and `isUserSessionRevoked(userId, tokenIat, tokenAuthTime)` in auth middleware.

3. **Truthful & Fail-Closed Password Reset Service:**
   - **Files:** `backend/services/emailService.js`, `backend/controllers/authController.js`
   - **Change:**
     - Created `emailService.js` checking whether outbound email providers (SMTP or transactional API) are configured.
     - In production (`NODE_ENV === 'production'`), if no email provider is configured, `POST /api/auth/forgot-password` fails closed with `HTTP 503 Service Unavailable`, refusing to pretend that an email was sent.
     - In development/test mode without an email provider, logs the reset link to the console for developer debugging.
     - Standardized response message to prevent user enumeration attacks: `"If an account with that email exists, password reset instructions have been dispatched."`.

4. **Single-Use, Hashed Password Reset Tokens:**
   - **Files:** `backend/services/tokenService.js`, `backend/controllers/authController.js`
   - **Change:**
     - Reset tokens are generated as 32-byte cryptographically secure random strings with 15-minute TTL.
     - Hashed at rest using SHA-256.
     - Marked as `used: true` immediately upon consumption in `resetPassword`. Replay attempts return `HTTP 400 Bad Request` (`This reset token has already been used.`).

5. **Session Invalidation on Password Reset:**
   - **File:** `backend/controllers/authController.js`
   - **Change:** Upon successful password reset, `revokeAllUserSessions(userId)` is called. Any active sessions issued prior to the reset are rejected on their subsequent request with `HTTP 401 Unauthorized`.

6. **Dedicated Logout Endpoint:**
   - **Files:** `backend/routes/authRoutes.js`, `backend/controllers/authController.js`
   - **Change:** Added `POST /api/auth/logout`. Revokes the active JWT token via `revokeToken(token)`; subsequent requests return `HTTP 401 Unauthorized`.

7. **Registration Input Validation & Sanitization:**
   - **File:** `backend/controllers/authController.js`
   - **Change:** Enforced boundary limits on registration: name (2-150 chars), email (max 255 chars, regex validated), password (6-128 chars to prevent bcrypt CPU exhaustion DoS), and phone (format validated). Client-supplied `role` is strictly ignored and hardcoded to `'CITIZEN'`.

8. **Abuse Rate Limiting on Authentication Routes:**
   - **File:** `backend/routes/authRoutes.js`
   - **Change:** Added dedicated rate limiters:
     - `passwordResetLimiter`: 10 requests per 15 minutes per IP on `/forgot-password` and `/reset-password`.
     - `registerLimiter`: 15 requests per 15 minutes per IP on `/register`.

9. **Documentation Updates:**
   - **Files:** `DEPLOYMENT.md`, `.env.example`, `backend/.env.example`
   - **Change:** Documented Outbound Email Delivery requirements, fail-closed production behavior, and configuration parameters (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`).

---

## Phase 3 Execution & Hardening Details

### Objective
Ensure data durability, transaction atomicity, relational integrity, non-destructive schema migrations, fail-closed production database policy, and eliminate silent data-loss risks from in-memory fallbacks.

### Key Changes Implemented

1. **Fail-Closed In-Memory Fallback Policy:**
   - **Files:** `backend/config/db.js`, `backend/server.js`
   - **Change:**
     - Implemented `isMemoryFallbackAllowed()`. In production (`NODE_ENV === 'production'`), in-memory fallback is strictly disallowed and returns `false` unless explicitly authorized via `ALLOW_IN_MEMORY_FALLBACK=true`.
     - Implemented Express middleware `databaseGuard` mounted at `app.use('/api', db.databaseGuard)` on all API routes.
     - Adds truthful transparency headers to every API response:
       - `X-ZenCity-Data-Source: postgresql` or `X-ZenCity-Data-Source: in-memory-demo`
       - `X-ZenCity-Demo-Mode: false` or `X-ZenCity-Demo-Mode: true`
     - When PostgreSQL is offline in production mode without explicit fallback opt-in, `databaseGuard` intercepts API requests and immediately returns `HTTP 503 Service Unavailable` (`Database service is unavailable. Production mode does not allow in-memory fallbacks.`), completely preventing silent mutations to ephemeral RAM.
     - Exported `_setPostgresAvailableForTesting()` helper for unit test harness validation.

2. **Truthful Health Diagnostics:**
   - **File:** `backend/server.js`
   - **Change:** Updated `handleHealthCheck` to report truthful database engine and connection status (`database: 'postgresql_connected' | 'memory_fallback'`, `database_engine: 'PostgreSQL' | 'In-Memory Relational Engine'`, `demo_mode: !isOnline`). Returns `HTTP 503` when database is offline in production with fallback disabled.

3. **Unique Constraint Race Condition Handling:**
   - **File:** `backend/controllers/authController.js`
   - **Change:** Handled PostgreSQL error code `23505` (`unique_violation` on `users.email`). If concurrent registration requests race past application-level `findByEmail`, the database constraint violation is caught cleanly and returns `HTTP 409 Conflict` (`A user with this email address already exists.`) rather than an unhandled `HTTP 500`.

4. **Production Seed Script Guard:**
   - **File:** `backend/scripts/seed.js`
   - **Change:** Added fail-closed check preventing mock/demo seed data from polluting production databases. When `NODE_ENV === 'production'`, execution terminates immediately unless explicitly authorized via `ALLOW_PRODUCTION_SEED=true`.

5. **Production Database Reset Guard & Package Script:**
   - **Files:** `backend/scripts/reset.js`, `backend/package.json`
   - **Change:**
     - Created `backend/scripts/reset.js` executing `database/reset.sql`.
     - In production mode (`NODE_ENV === 'production'`), execution aborts with error code 1 unless explicit confirmation code is supplied: `CONFIRM_DESTRUCTIVE_RESET=yes_destroy_production_database`.
     - Added npm script `"db:reset": "node scripts/reset.js"` to `backend/package.json`.

6. **Migration & Schema Canonical Architecture Documentation:**
   - **Files:** `database/schema.sql`, `database/views.sql`, `database/BACKUP_AND_RESTORE.md`
   - **Change:**
     - Updated header documentation across `database/schema.sql` and `database/views.sql` clarifying that `database/migrations/` is the canonical version-controlled source for schema evolution.
     - Documented `database/schema.sql` and `views.sql` as consolidated academic reference artifacts demonstrating 3NF relational normalization and analytical views.
     - Documented the strict relationship between consolidated reference DDL and ordered numbered migrations.

7. **Disposable Database Lifecycle Verification Suite:**
   - **File:** `backend/tests/disposable_db_lifecycle.test.js`
   - **Change:**
     - Created automated end-to-end lifecycle verification suite running against a fresh disposable PostgreSQL database (`zencity_disposable_lifecycle_test_db`).
     - Tested 8 distinct capabilities:
       1. Running all 3 sequential migrations from scratch (`001_initial_schema.sql`, `002_create_views.sql`, `003_performance_indexes.sql`).
       2. Migration runner idempotency on repeat runs.
       3. Presence and structure of all 8 core 3NF tables.
       4. Presence of all 6 analytical SQL views.
       5. Seed script execution and idempotency (`ON CONFLICT DO NOTHING`).
       6. Analytical view execution and metric calculations on seeded data.
       7. Foreign key `ON DELETE RESTRICT` constraint enforcement against orphan cascades.
       8. Multi-table transaction rollback atomicity under error conditions.


---

## Phase 4 Execution & Hardening Details

### Objective
Enforce strict API contracts, eliminate malformed and oversized payloads, prevent file upload spoofing and arbitrary code execution via binary magic-byte inspection, sanitize query and mutation inputs, clamp pagination and spatial bounds, and ensure graceful degradation with truthful observability headers when downstream microservices are offline.

### Key Changes Implemented

1. **Binary Magic-Byte Inspection & File Upload Defense-in-Depth:**
   - **Files:** `backend/middleware/upload.js`, `backend/routes/complaintRoutes.js`
   - **Change:**
     - Implemented `isValidImageBuffer(buffer)` inspecting binary magic byte signatures (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF ... WEBP`).
     - Added dangerous executable extension blacklist (`.exe`, `.sh`, `.bat`, `.cmd`, `.php`, `.js`, `.py`, `.svg`, `.html`).
     - Sanitized uploaded filenames using `path.basename` and stripped illegal/control characters to prevent path traversal.
     - Added Express middleware `validateUploadedImage` mounted on complaint creation. Immediately unlinks/destroys spoofed or invalid files from disk and returns `HTTP 400 Bad Request` (`Uploaded file is not a valid image.`).

2. **Payload Ceilings & Centralized Error Handler Hardening:**
   - **File:** `backend/server.js`
   - **Change:**
     - Enforced `express.json({ limit: '1mb' })` and `express.urlencoded({ extended: true, limit: '1mb' })` payload ceilings.
     - Hardened centralized error handler to catch `SyntaxError` (malformed JSON -> `HTTP 400 Bad Request`), `entity.too.large` (oversized body -> `HTTP 413 Payload Too Large`), and `MulterError` (`LIMIT_FILE_SIZE` -> `HTTP 400 Bad Request`, max 5MB).

3. **Hardened Static Asset Serving:**
   - **File:** `backend/server.js`
   - **Change:**
     - Configured static `/uploads` serving with strict security headers: `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'`, `dotfiles: 'ignore'`, and `index: false`.
     - Added explicit fallback handler for missing uploaded files returning `HTTP 404 Not Found` (`Requested image not found.`) rather than falling through to application routers.

4. **Input Boundary Enforcement & Sanitization across Mutating Endpoints:**
   - **Files:** `backend/controllers/complaintController.js`, `backend/controllers/feedbackController.js`, `backend/controllers/categoryController.js`, `backend/controllers/userController.js`
   - **Change:**
     - Enforced string trimming and character bounds: complaint `title` (3-200 chars), `description` (5-2000 chars), `location_text` (max 255 chars), status update/assignment `remarks` (max 500 chars).
     - Feedback: rating clamped to 1-5, `comment` trimmed and capped at 1000 characters.
     - Categories: `category_name` (2-100 chars), `category_group` (2-50 chars), `description` (max 255 chars). Handled PostgreSQL `23505` unique constraint with `HTTP 409 Conflict`.
     - Users: validated `department_id` to positive integers; verified database update `rowCount === 0` returning `HTTP 404 Not Found` when user is absent.
     - Preserved live database check (`is_active` -> 403, `role` synchronization -> 403) without invalidating sessions on standard status edits.

5. **Spatial Query Clamping & Canonical Routing:**
   - **Files:** `backend/controllers/mapController.js`, `backend/routes/mapRoutes.js`
   - **Change:**
     - Clamped map query `limit` parameter to `[1, 1000]` (default 500).
     - Sanitized `status` and `priority` query filters against allowable enum sets.
     - Added canonical root route `router.get('/', authenticateToken, mapController.getMapComplaints)` so both `/api/map` and `/api/map/complaints` resolve reliably.

6. **Microservice Resilience & Degraded State Signaling:**
   - **File:** `backend/controllers/analyticsController.js`
   - **Change:**
     - When the downstream Python FastAPI service circuit breaker is open or offline, fallback responses set the truthful header `X-ZenCity-Analytics-Degraded: true` and include `degraded: true` in the JSON body.

7. **Expanded Backend Robustness Verification Test Suite:**
   - **File:** `backend/tests/backend_robustness.test.js`
   - **Change:**
     - Added Section 5 with 9 comprehensive tests:
       1. Rejection of malformed JSON with HTTP 400.
       2. Rejection of oversized JSON payloads (> 1MB) with HTTP 413.
       3. Binary magic-byte inspection rejecting spoofed images.
       4. Static `/uploads/` returning HTTP 404 for missing assets.
       5. Map limit clamped to max 1000.
       6. Short complaint title (< 3 chars) rejected with HTTP 422.
       7. Short complaint description (< 5 chars) rejected with HTTP 422.
       8. Short category name (< 2 chars) rejected with HTTP 422.
       9. Live role synchronization immediately preventing stale token elevation (HTTP 403).


---

## Phase 5 Execution & Hardening Details

### Objective
Harden client-side reliability, eliminate blank-white-screen unhandled exceptions with React error boundaries, provide truthful offline network indicators, enforce responsive overflow containers across 100% of data tables, enhance accessibility (WAI-ARIA roles, labels, live regions), and synchronize client logout with server-side token revocation.

### Key Changes Implemented

1. **React ErrorBoundary Component & Application Isolation:**
   - **Files:** `frontend/src/components/ErrorBoundary.jsx`, `frontend/src/layout/AppLayout.jsx`, `frontend/src/main.jsx`
   - **Change:**
     - Created `ErrorBoundary.jsx` implementing React error lifecycle methods (`getDerivedStateFromError`, `componentDidCatch`).
     - Catches unhandled JavaScript rendering crashes in child components (e.g. data visualization charts, unexpected API properties).
     - Renders an accessible, styled civic recovery view with `role="alert"` and `aria-live="assertive"` providing "Reload Component" and "Return to Dashboard" actions.
     - Wrapped both the application root (`main.jsx`) and the dynamic content outlet (`AppLayout.jsx`).

2. **Offline Network Resilience & Status Banner:**
   - **File:** `frontend/src/layout/AppLayout.jsx`
   - **Change:**
     - Added live network connectivity detection using `navigator.onLine` and `online`/`offline` window event listeners.
     - When offline, renders a persistent, accessible amber notification banner with `role="status"` and `aria-live="polite"` informing municipal officers and citizens that actions may be delayed until internet access is restored.

3. **100% Table Overflow Responsiveness:**
   - **File:** `frontend/src/pages/admin/ReportsPage.jsx`
   - **Change:**
     - Wrapped the Municipal Department Performance table and Major Civic Categories table in `<div className="overflow-x-auto">` responsive containers.
     - Now 12 out of 12 data table pages across the entire application feature responsive horizontal scroll wrappers on mobile and tablet viewports.

4. **WAI-ARIA Accessibility & Form Alert Hardening:**
   - **Files:** `frontend/src/pages/LoginPage.jsx`, `frontend/src/pages/RegisterPage.jsx`, `frontend/src/pages/ForgotPasswordPage.jsx`, `frontend/src/pages/ResetPasswordPage.jsx`, `frontend/src/pages/citizen/ReportProblem.jsx`
   - **Change:**
     - Form error banners and status messages now declare explicit `role="alert"` or `role="status"` with `aria-live="polite"` so screen readers immediately announce validation failures.
     - Evidence photo upload input given explicit `id="c-image-upload"` linked to `htmlFor="c-image-upload"` and `aria-label="Upload photographic evidence"`.
     - Remove photo icon button given accessible `aria-label="Remove uploaded photograph"`.
     - Total `aria-*` attribute occurrences increased from 12 to 23 across frontend source files.

5. **Client-to-Server Logout Synchronization:**
   - **Files:** `frontend/src/services/api.js`, `frontend/src/context/AuthContext.jsx`
   - **Change:**
     - Added `authApi.logout = () => api.post('/auth/logout')` in `api.js`.
     - Updated `AuthContext.logout()` to asynchronously invoke `authApi.logout()`, ensuring the server-side JWT token revocation list in `tokenService.js` is updated immediately when a user signs out.

6. **Expanded Frontend Reliability Test Suite:**
   - **File:** `frontend/tests/frontend_reliability.test.js`
   - **Change:**
     - Added Section 7 (ErrorBoundary & Offline Resilience: 3 tests) and Section 8 (Accessibility & Responsive Verification: 3 tests).
     - Frontend test suite expanded from 17 to 23 tests, with 100% pass rate.
     - Verified code-splitting production bundle via `npm run build` in 7.91s.

---

## Phase 6 Execution & Hardening Details

### Objective
Harden the Python Data Visualization microservice (`data_visualization/`), verify mathematical invariants of civic KPI calculations, enforce connection pool resilience against stale database connections, implement fail-closed database connection handling in production, guard data processing pipelines against zero-row / empty datasets, ensure headless execution across all environments, and eliminate deprecated library warnings.

### Key Changes Implemented

1. **SQLAlchemy Connection Pool Hardening (`pool_pre_ping=True`):**
   - **File:** `data_visualization/database/db_connection.py`
   - **Change:** Configured SQLAlchemy `create_engine()` with `pool_pre_ping=True`. The engine now tests live PostgreSQL connections before issuing analytical queries, eliminating stale connection errors caused by idle timeouts, socket resets, or container restarts.

2. **Truthful Fail-Closed Production Database Architecture:**
   - **File:** `data_visualization/database/db_connection.py`
   - **Change:** Hardened `load_data_from_db_or_seed()`. When `NODE_ENV === 'production'` or `ENVIRONMENT === 'production'`, database connection failures raise a `RuntimeError` rather than silently falling back to the mock `seed.sql` parser, unless explicitly overridden via `ALLOW_IN_MEMORY_FALLBACK=true`. This preserves parity with the backend fail-closed policy established in Phase 3.

3. **Empty Dataset Resiliency in Data Processing:**
   - **File:** `data_visualization/utils/data_processing.py`
   - **Change:** Added an explicit guard in `clean_and_prepare_data()` for zero-complaint / empty DataFrames. Constructs an empty enriched DataFrame with all standard analytical columns (`resolution_hours`, `resolution_days`, `is_overdue`, `category_name`, `department_name`, etc.) without throwing `IndexError` on positional lookups (`iloc[0]`).

4. **Safe Delimiter & Non-Standard Ward Parsing:**
   - **Files:** `data_visualization/analysis/ward_analysis.py`, `data_visualization/analysis/resolution_analysis.py`
   - **Change:** Replaced unsafe string splitting (`w.split(" - ")[1]`) with safe conditional fallbacks (`w.split(" - ")[1] if isinstance(w, str) and " - " in w else str(w)`). Prevents runtime `IndexError` crashes when municipal wards are named without standard hyphens or delimiters.

5. **Universal Headless Matplotlib Backend (`Agg`):**
   - **Files:** `data_visualization/main.py`, `data_visualization/api.py`, `data_visualization/test_api_baseline.py`, `data_visualization/analysis/*.py`
   - **Change:** Configured `matplotlib.use("Agg")` across all modules and tests prior to importing `matplotlib.pyplot`. Completely eliminates dependency on Tkinter / X11 GUI display servers (`_tkinter.TclError`), ensuring headless server execution in Docker, CI/CD, and Windows/Linux services.

6. **Seaborn Boxplot Warning Mitigation:**
   - **Files:** `data_visualization/analysis/resolution_analysis.py`, `data_visualization/analysis/category_analysis.py`
   - **Change:** Wrapped Seaborn boxplot invocations in `warnings.catch_warnings()` filtering Matplotlib 3.11 `vert: bool was deprecated` notices. Guarded percentage computations against zero divisions when datasets are empty.

7. **Expanded Analytics Invariants & Reliability Test Suite:**
   - **File:** `data_visualization/test_api_baseline.py`
   - **Change:**
     - Added Section 5 with 6 new tests (expanding test suite from 18 to 24 tests):
       1. `test_mathematical_kpi_invariants`: Verifies `total_complaints == resolved + in_progress + pending + rejected` and resolution rate accuracy.
       2. `test_database_engine_pool_pre_ping`: Asserts `engine.pool._pre_ping is True`.
       3. `test_production_fail_closed_db_connection`: Simulates connection failure in production and asserts `RuntimeError` is thrown.
       4. `test_production_fallback_allowed_when_flag_enabled`: Verifies fallback is permitted only when `ALLOW_IN_MEMORY_FALLBACK=true`.
       5. `test_clean_and_prepare_data_empty_dataset`: Verifies empty dataset processing completes without `IndexError`.
       6. `test_safe_ward_name_splitting`: Verifies non-delimited ward names execute cleanly across ward and resolution analyses.

---

## Phase 7 Execution & Hardening Details

### Objective
Establish sustainable, automated continuous integration (CI) workflows, eliminate test flake across diverse environments (Windows, POSIX, Docker, headless runners), formalize pre-commit and pre-push verification scripts, standardize testing commands in workspace configurations, and provide comprehensive CI architecture documentation.

### Key Changes Implemented

1. **Modernized GitHub Actions Multi-Job CI Workflow:**
   - **File:** `.github/workflows/ci.yml`
   - **Change:**
     - Added an isolated PostgreSQL 15-alpine service container with container health-check polling (`pg_isready`) for the `backend-test` job.
     - Automated database schema migrations (`npm run migrate`) and test dataset seeding (`npm run seed`) prior to backend test execution.
     - Created independent parallel jobs:
       - `backend-test`: PostgreSQL service container, `npm audit`, migrations, seeds, and 198 unit/integration tests.
       - `frontend-build`: Node.js 20 setup, 23 accessibility/reliability tests, and Vite production bundle compilation.
       - `analytics-test`: Python 3.11 setup, dependency installation, syntax compilation check, and 24 pytest tests.
       - `container-validation`: Docker Compose configuration validation and build context syntax checks across all 3 Dockerfiles.

2. **Standalone CI & Pre-Commit Verification Runner:**
   - **File:** `scripts/verify_ci.js`
   - **Change:**
     - Developed a comprehensive single-command verification script executing 5 sequential verification stages:
       1. Secret & Configuration Hygiene Audit (checks `.gitignore` and `.env.example`).
       2. Unified Multi-Service Test Suite (`run_all_tests.js` - 245 tests).
       3. Live API Integration & Workflow Verification (`api_integration_runner.js` - 53 scenarios).
       4. Automated Security & RBAC Audit (`security_audit_runner.js` - 11 tests).
       5. Frontend Production Distribution Build (`vite build`).
     - Emits structured terminal progress badges and deterministic exit codes (`0` on total success, `1` on failure).

3. **Python Dependency Formalization:**
   - **File:** `data_visualization/requirements.txt`
   - **Change:** Added `pytest>=7.0.0` to requirements, ensuring automated CI runners and newly provisioned developer environments install the test runner alongside application dependencies.

4. **Standardized Workspace Scripts in Root `package.json`:**
   - **File:** `package.json`
   - **Change:** Added top-level npm commands:
     - `npm test`: Runs `scripts/run_all_tests.js` (245 tests across all services).
     - `npm run test:integration`: Runs live API integration runner.
     - `npm run test:security`: Runs automated security audit runner.
     - `npm run test:analytics-verify`: Runs Python analytics verification runner.
     - `npm run verify:ci`: Executes full 5-stage pre-commit verification pipeline.

5. **CI & Testing Strategy Architecture Guide:**
   - **File:** `docs/CI_AND_TESTING_GUIDE.md`
   - **Change:** Authored a comprehensive technical reference document detailing the testing matrix, GitHub Actions architecture diagram, pre-commit execution instructions, and anti-flake engineering practices.

---


## Phase 8 Execution & Hardening Details

### Objective
Harden container deployment manifests, enforce resource boundaries (CPU and memory quotas) and log rotation to protect host stability, provide automated database backup and disaster recovery tooling with production safeguards, clarify container network isolation and developer overrides, and maintain exhaustive deployment documentation.

### Key Changes Implemented

1. **Container Resource Quotas & Log Rotation:**
   - **File:** `docker-compose.prod.yml`
   - **Change:**
     - Enforced resource limits across all services under `deploy.resources.limits`:
       - PostgreSQL: 1.5 CPUs, 1024MB RAM.
       - Backend: 1.0 CPU, 512MB RAM.
       - Analytics: 1.5 CPUs, 1024MB RAM.
       - Frontend: 0.5 CPU, 256MB RAM.
     - Configured Docker `json-file` logging driver with `max-size: "50m"` and `max-file: "3"` across all services, preventing container logs from exhausting production disk space while retaining 150MB of historical telemetry per container.

2. **Automated Database Backup & Disaster Recovery Tooling:**
   - **Files:** `backend/scripts/backup.js`, `backend/scripts/restore.js`, `backend/package.json`
   - **Change:**
     - Created `backend/scripts/backup.js`: Creates timestamped SQL backups in `database/backups/`. Detects `pg_dump` CLI in system PATH for native compressed archives, or falls back to programmatic table export via `pg` client.
     - Created `backend/scripts/restore.js`: Restores specified SQL dump (or auto-discovers most recent snapshot). Enforces fail-closed production safeguard requiring `CONFIRM_DESTRUCTIVE_RESTORE=yes_restore_database` before executing.
     - Added npm scripts `"db:backup": "node scripts/backup.js"` and `"db:restore": "node scripts/restore.js"` in `backend/package.json`.
     - Validated backup generator producing a verified 2.3 MB SQL snapshot (`database/backups/zencity_backup_2026-10-10T22-07-40.sql`).

3. **Container Health & Network Topology Verification:**
   - **Files:** `devops_audit_runner.js`, `docker-compose.yml`, `docker-compose.prod.yml`, `docker-compose.dev.yml`
   - **Change:**
     - Verified syntax across all 3 Docker Compose manifests with `docker compose config --quiet` (0 errors).
     - Executed `devops_audit_runner.js` verifying container health, health checks (`pg_isready`, `/health`, `/docs`), and strict network segregation (PostgreSQL 5432 and Analytics 8000 private to `zencity-network`).

4. **Runbook & Deployment Documentation Hardening:**
   - **Files:** `DEPLOYMENT.md`, `README.md`
   - **Change:**
     - Documented backup and restore operations (`npm run db:backup`, `npm run db:restore`).
     - Clarified production network isolation where internal data services are unreachable directly from the host, and documented the developer override (`docker compose -f docker-compose.yml -f docker-compose.dev.yml up`) for local debugging on `127.0.0.1`.

---

---

## Phase 9 Execution & Handening Details

### Objective
Complete final academic capstone verification, demonstrate adherence to all DBMS relational normalization (3NF) requirements and analytical view definitions, execute and validate complex SQL queries, confirm high-resolution Python data visualization chart generation and statistical parity, verify end-to-end multi-role civic workflows (Citizen, Officer, Admin), and generate the comprehensive academic handover package.

### Key Changes & Deliverables Implemented

1. **Academic Capstone Acceptance & Demonstration Suite:**
   - **File:** `scripts/academic_acceptance_runner.js`
   - **Change:**
     - Developed a comprehensive single-command verification suite executing 31 automated acceptance checks across 6 sections:
       1. DBMS 3NF Relational Schema: Asserts presence of all 8 core tables, 13 foreign keys enforcing referential integrity, 10 domain check constraints, and 13 performance B-Tree indexes on complaints.
       2. Analytical SQL Views: Queries and validates all 6 analytical SQL views (`monthly_complaint_statistics`, `department_performance`, `ward_complaint_summary`, `complaint_resolution_statistics`, `category_statistics`, `overdue_complaints`).
       3. Complex Analytical SQL Queries: Executes all 7 queries from `database/queries.sql` demonstrating window functions, CTEs, running totals, lag/lead functions, percentile statistics (`PERCENTILE_CONT`), `HAVING` clauses, and duration math.
       4. Python Data Visualization Pipelines: Verifies all 8 static chart PNGs are valid high-res assets (>20KB) and confirms mathematical parity between Python analytics KPIs and live PostgreSQL records.
       5. End-to-End Persona Workflows: Executes full live lifecycle across Citizen (registration, complaint filing, map pin verification, feedback submission), Municipal Officer (authentication, `IN_PROGRESS` transition, `RESOLVED` transition), and Municipal Administrator (assignment, dashboard views, cache refresh).
       6. Production Safety & Hardening: Confirms database backup integrity (2.3 MB SQL dump), destructive reset guard, and container network isolation.
     - Registered npm script `"test:academic": "node scripts/academic_acceptance_runner.js"` in root `package.json`.

2. **Comprehensive Academic Capstone Handover Documentation:**
   - **File:** `docs/ACADEMIC_CAPSTONE_HANDOVER.md`
   - **Change:**
     - Authored an exhaustive technical reference document covering:
       - Architectural topology and container bridge isolation diagram.
       - Formal 1NF, 2NF, and 3NF normalization proofs across all 8 tables.
       - Relational Entity-Relationship data dictionary with constraints.
       - Analytical view specifications and query logic.
       - Complex SQL query academic rubric mappings.
       - Python data visualization pipeline catalog and statistical methodology.
       - Role-Based Access Control (RBAC) security proofs.
       - Operational disaster recovery runbooks.
       - Formal sign-off and project acceptance matrix.

3. **Platform Status:**
   - 100% of all 9 roadmap phases (Preflight through Phase 9) successfully completed and verified.
   - Zero open regressions across 245 unified tests and 31 academic acceptance checks.

---

## Test & Audit Verification Evidence

| Test Suite / Runner | Command | Tests Run | Result | Evidence / Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Academic Acceptance Suite** | `node scripts/academic_acceptance_runner.js` | 31 checks | **PASS** | 3NF schema, 6 views, 7 queries, 8 charts, and full Citizen/Officer/Admin lifecycle verified. |
| **Unified Test Suite** | `node scripts/run_all_tests.js` | 245 | **PASS** | 198 backend, 23 frontend, 24 Python analytics tests passed (0 failures). |
| **CI & Pre-Commit Runner** | `node scripts/verify_ci.js` | 5 stages | **PASS** | Hygiene, Unified (245 tests), API Integration (53), Security (11), Vite Build in ~53s. |
| **Python Analytics Suite** | `pytest test_api_baseline.py` in `data_visualization/` | 24 | **PASS** | 24 passed (invariants, pooling, fail-closed policy, safe splitting). |
| **Analytics Verification Runner** | `node backend/tests/analytics_verification_runner.js` | 7 | **PASS** | High-res PNG verification, FastAPI endpoints, KPI bounds, Express proxy, path traversal defense, and circuit breaker. |
| **Frontend Reliability Suite** | `npm test` in `frontend/` | 23 | **PASS** | ErrorBoundary, offline banner, 12 table overflow wrappers, form alert roles, logout integration, and build artifacts verified. |
| **Backend Robustness Suite** | `node --test backend/tests/backend_robustness.test.js` | 32 | **PASS** | Standard error handling, input bounds, status transitions, role enforcement, payload limits, and upload safety verified. |
| **Disposable DB Lifecycle Suite** | `node --test backend/tests/disposable_db_lifecycle.test.js` | 8 | **PASS** | Fresh disposable PostgreSQL database migrated from scratch, seeded, queried, and verified in ~1 second. |
| **Database Integrity Suite** | `node --test backend/tests/database_integrity.test.js` | 33 | **PASS** | Schema safety, check constraints, migration atomicity, seed idempotency, analytical views, pool resilience, fail-closed guards. |
| **Database Concurrency Suite** | `node backend/tests/db_concurrency_test.js` | 3 | **PASS** | Row-level locking (`SELECT FOR UPDATE`), multi-table transaction rollback, check constraint enforcement. |
| **Security & RBAC Suite** | `node --test backend/tests/security_and_rbac.test.js` | 37 | **PASS** | Deactivation blocking, role sync, single-use token replay rejection, session invalidation on reset, logout revocation, and prod fail-closed reset verified. |
| **API Integration Runner** | `node backend/tests/api_integration_runner.js` | 53 | **PASS** | All 53 API scenarios passed across all roles, workflows, and edge cases. |
| **Automated Security Audit** | `node backend/tests/security_audit_runner.js` | 11 | **PASS** | 11 passed, 0 failed (privilege escalation, IDOR, SQLi, stored XSS, token tampering). |
| **DevOps Audit Runner** | `node devops_audit_runner.js` | 3 checks | **PASS** | Docker Compose and Dockerfile audits passed; zero exposed internal host ports; live containers verified. |
| **Accessibility & Responsive** | `node a11y_responsive_runner.js` | 3 viewports | **PASS** | Headless Chrome rendered 375x812, 768x1024, 1280x800 viewports; 12/12 table pages responsive; 23 aria-* attributes verified. |

---

## Safe Credential Rotation Checklist

1. **PostgreSQL Credentials:** Rotate `DB_PASSWORD` in production database and `.env`.
2. **JWT Secret:** Generate a new cryptographically random 64-character hex string for `JWT_SECRET`.
3. **Internal Service Key:** Generate a separate random 64-character hex string for `INTERNAL_SERVICE_KEY`.
4. **Email Provider Credentials:** If enabling self-service password reset in production, configure SMTP credentials with TLS encryption.

---

## Platform Hardening & Handover Completion

**ALL PHASES (PREFLIGHT THROUGH PHASE 9) COMPLETED AND ACCEPTED**
- **Production Status:** Ready for production deployment and academic grading demonstration.
- **Verification Commands:**
  - Complete Academic Acceptance: `npm run test:academic` (31/31 checks PASS)
  - Unified Test Suite: `npm test` (245/245 tests PASS)
  - Pre-Commit & CI Pipeline: `npm run verify:ci` (5/5 stages PASS)
  - Automated Backup: `npm --prefix backend run db:backup` (Verified 2.3 MB snapshot)
- **Primary Handover Documentation:** [`docs/ACADEMIC_CAPSTONE_HANDOVER.md`](./ACADEMIC_CAPSTONE_HANDOVER.md)

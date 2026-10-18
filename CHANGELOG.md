# Changelog

All notable changes to ZenCity are documented here.
Format: [Semantic Version] — YYYY-MM-DD

## [Unreleased]

### Testing (Improvement roadmap, Phase 5)
- Playwright end-to-end suite (`e2e/`): full complaint lifecycle through the UI (register, file, assign, work, resolve, rate, track by code), citizen dispute, expired and revoked sessions, public tracking privacy, and no horizontal scrolling at 375 px. Runs its own API and Vite on ports 5055/5175 against a seeded PostgreSQL; new CI job uploads the report on failure
- Unit tests for the complaint rules imported from the real modules (full state-machine matrix, admin overrides, `resolved_at`, SLA due dates, visibility scope); security tests for cross-account access on every complaint endpoint, role escalation and tracking-code guessing; Python tests for every analysis module on a hand-checkable fixture
- Removed tests that checked source text or tested their own copies of the rules (`frontend/tests/frontend_reliability.test.js`, `complaintController.unit.test.js`); their meaningful checks were rewritten as behaviour tests (role navigation, error boundary, offline banner, skip link, image URLs, the shipped `index.html`)
- Latency budgets moved to `backend/tests/perf` and run alone (`npm run test:perf`), because inside the parallel suite they measured CPU contention and failed intermittently. CI runs them as a separate step, and the analytics job now runs every Python test file

### Fixed (found by the new tests)
- Analytics output could contain `NaN` (no variance in ward volumes, or a priority with nothing resolved yet), which Python wrote as invalid JSON that the API could not parse. Those values are now `null`, the dashboard says "not defined"/"no data yet", and the pipeline writes with `allow_nan=False` so it fails loudly instead
- The officer status dialog offered RESOLVED for ASSIGNED complaints (always rejected by the API), listed RESOLVED twice for IN_PROGRESS, and showed "Update Status" on rejected or withdrawn cases. It now offers only the allowed moves

### Performance (Improvement roadmap, Phase 4)
- Auth lookup cache (`services/authCache.js`): the user row, session-revocation time and "token not revoked" answer are cached per instance for `AUTH_CACHE_TTL_MS` (default 30 s, `0` disables). This instance clears entries the moment it logs a token out, revokes sessions or changes a user; other instances' changes apply within the TTL. Authenticated requests go from 4 database queries to 1; on a local benchmark throughput rose from about 650 to 1,100 req/s and p50 latency fell from about 29 ms to 16 ms
- Migration `013_user_recent_indexes.sql`: `(user_id, created_at DESC)` indexes on complaints and notifications. On a ~100k-complaint copy the citizen list page went from 3.0 ms to 0.12 ms and the notification list from 5.5 ms to 0.2 ms; the SLA job's notification lookup also uses it. Full study in `docs/QUERY_PERFORMANCE.md`
- Analytics service runs one generation at a time (a refresh during the 30-minute job gets 409, passed to the admin as "already being regenerated"), and `analytics_output.json` is written atomically so readers never see a half-written file
- Admin-only chart images use `Cache-Control: private` instead of `public`
- The unread-notification badge stops polling while the tab is hidden and refreshes when it becomes visible again

### Added & Fixed (Improvement roadmap, Phase 3)
- Account management: `PATCH /api/auth/me` (name, phone) and `POST /api/auth/change-password` (checks the current password, signs out every other session and returns a fresh token for this one). The profile page has an editable details form and a change-password form instead of linking to "forgot password"
- Complaint page explains why it cannot open a complaint: not available to your account (403, with a link to tracking by code), does not exist (404), or a connection problem
- Tracking code on the complaint page can be copied, and its `/track/<code>` link copied or shared through the device share sheet
- One address per page: `/profile`, `/notifications`, `/admin/settings` and `/track`; the old `/citizen/profile`, `/officer/profile`, `/admin/profile`, `/citizen/notifications`, `/settings` and `/citizen/track` redirect there
- Production builds no longer show localhost endpoints or demo passwords on the System Reference page, or the demo-account buttons on sign-in (shown in development and when `VITE_DEMO_MODE=true`, which the Render demo sets)
- Accessibility: dialogs no longer steal focus from the field you are typing in (the focus effect re-ran on every parent render); a "Skip to main content" link; field errors on sign-in, registration and profile forms are linked with `aria-describedby`; decorative button icons are hidden from screen readers; input borders (`--c-line-strong`) raised to at least 3:1 contrast in both themes. All 32 text/background token pairs meet 4.5:1

### Changed (Improvement roadmap, Phase 2)
- PostgreSQL is the only data store: the in-memory "demo" database, `seed.json`, the regex seed parsers (Node and Python) and `ALLOW_IN_MEMORY_FALLBACK` are gone. `/health` reports unhealthy and `/api` routes answer 503 while the database is down; a database that comes back is used immediately
- Complaints are handled by `services/complaintService.js` (state machine, transactions, notifications, email) over `repositories/complaintRepository.js`, with `db/withTransaction.js`; controllers only map HTTP. All routes use `asyncHandler` and zod schemas (`validation/`), and errors follow one convention: 400 malformed input/ID, 401 auth, 403 forbidden, 404, 409 conflict/duplicate, 422 field validation, 503 dependency down
- One visibility rule (`services/complaintScope.js`) for list, detail and map: officers see complaints assigned to them or routed to their department; the officer queue still defaults to their own cases (`?assigned=all` widens it); only the assigned officer sees reporter contact details
- Disputes are recorded in `complaints.disputed_at` (migration `012_complaint_disputed_at.sql`, backfilled from history) instead of matching remark text
- Complaint edits follow the filing rules, write an audit row in the status history and delete a replaced photo; withdrawing notifies the assigned officer; complaints cannot be filed under an inactive category
- Deactivating an officer, removing the OFFICER role or moving them to another department returns their open cases to SUBMITTED for reassignment and notifies admins
- Removed: the purpose-bound JWT password-reset path, the duplicate `/api/analytics/export/complaints.csv` route (use `/api/analytics/export`, which gained due date, rating and description columns), the `python main.py` fallback inside the API, the test-only chart auth bypass, and `swagger-jsdoc`
- Login runs a bcrypt comparison for unknown emails too and only reveals a deactivated account to someone with the right password; search escapes LIKE wildcards; the revoked-token cache expires entries
- CI: the analytics job now runs against a PostgreSQL service loaded with schema, views and seed

### Security & Fixed (Improvement roadmap, Phase 1)
- Expired or invalid JWTs now return **401** (was 403), so the SPA clears the session and returns to sign-in instead of failing every request; the interceptor no longer reloads when already on `/login`
- Public docket is looked up by an unguessable 12-character `tracking_code` (migration `011_complaint_tracking_code.sql`) instead of the sequential complaint ID, and returns status-level fields only (no description, photo, location, officer or history remarks). `GET /api/complaints/public/:id` became `GET /api/complaints/public/:code`; `/citizen/complaints/:id` now requires sign-in. The code is shown to the reporter after filing and on the complaint page
- Production compose files no longer load `seed.sql` (demo `password123` accounts); `docker-compose.dev.yml` adds it. New `npm run create-admin` creates the first production administrator. Compose rate-limit defaults now match the code (200 general / 10 login)
- `render.yaml`: service URLs and `CLIENT_URL` are entered as full absolute URLs, the demo seed is explicitly authorised with `ALLOW_PRODUCTION_SEED=true`, the analytics build no longer needs database access
- Complaint lifecycle: admins follow the state machine plus explicit overrides (reopen RESOLVED/CLOSED to IN_PROGRESS, reinstate REJECTED to SUBMITTED) that require remarks; `resolved_at` is cleared when a case reopens; ASSIGNED always has an officer (department-only routing keeps the complaint SUBMITTED); officers from another department are rejected
- The rate-limit header test no longer fails when CI sets `RATE_LIMIT_DISABLED=true`

### Changed
- Front end redesigned around a "complaint register" look: signboard blue, lane-marking yellow, Archivo + Public Sans (self-hosted), a road-centreline progress line for complaint status, sentence-case copy, no numbered or all-caps labels
- Dark mode (follows the OS, switchable from the top bar, remembered per browser, applied before first paint); charts and the map follow the theme
- Citizen-facing landing page copy; admin dashboard summary replaces eight identical tiles; complaint tables are single-line with fewer columns
- Design tokens and rationale documented in `docs/UI_REDESIGN.md`
- Department lines: each of the six departments has its own colour (a theme token). Complaint progress is a station line, solid in the department colour up to the current stage and dashed road marking beyond it; the same colours mark map pins and the landing page
- City map is now map-first: a register of complaints in view (most urgent first) beside the map, list and pins linked, map zooms to the data on first load
- Complaint page rebuilt as a docket (title, line, who has it, activity); report form puts the map beside the questions and shows which department a category goes to; track page shows a line per match
- Dates read day first ("7 Sep 2026", "3 days ago") instead of 9/7/2026; plainer wording in forms, dialogs and empty states
- Complete Frontend UI/UX Audit & Hardening (October 2026):
  - Hardened dark mode color tokens (`--c-warn`, `--c-cleared`, `--c-brand-strong`, `--c-signal-strong`) and daylight tokens (`--c-muted`, `--c-faint`) to guarantee WCAG AA contrast ratio >= 4.5:1 against white and panel surfaces
  - Public Docket & Unauthenticated Tracking: Added `GET /api/complaints/public/:id` with strict PII masking (reporter name, email, phone removed; coordinates rounded) and enabled unauthenticated tracking at `/track/:id` and `/citizen/complaints/:id`
  - Re-architected `Button` to be polymorphic supporting `to` (`Link`) and `href` (`<a>`), plus added `inverse` and `inverse-solid` design system variants, eliminating nested interactive DOM element errors and `!` CSS overrides across the SPA
  - Leaflet GIS Map Auto-Recenter: Implemented `<MapRecenter>` using `useMap().setView()` so the map dynamically centers whenever GPS or ward selection updates
  - Mobile Navigation & Header Polish: Responsive CTA labels (`Report` on $\le 640\text{px}$, `Report a problem` on desktop) preventing horizontal clipping at 375px
  - Dashboard Query Consolidation: Collapsed 6 concurrent API calls on CitizenDashboard into a single consolidated query
  - Built comprehensive dialog lifecycle for `Modal` and `MobileDrawer` (focus trapping, initial focus, focus restore on close, body scroll lock, unique title IDs)
  - Dynamic Role-Aware Back Navigation: Contextually routes to `/admin/complaints`, `/officer/assigned`, `/citizen/complaints`, or `/track` from Complaint Details
  - Differentiated Contextual Empty States: Added dedicated search/filter no-result empty states with one-click reset action buttons in Citizen, Officer, and Admin complaint registries
  - Recharts Tooltip Polish: Theme-aware `itemStyle` and `labelStyle` ensuring dark and daylight mode readability across all 7 analytics charts
  - Photo Attachment Card: Structured preview card displaying file name, formatted size (`X.XX MB` / `X KB`), and clear Change/Remove controls
  - Mobile Card View Wrap Safety: Added `flex-wrap gap-2` to badge and action rows in Users and Categories tables to prevent narrow viewport overflows
  - Wired global notification bell to `/notifications` with multi-role route alias
  - Added password visibility toggles, `aria-invalid`, `aria-describedby` error associations, and validation helper copy across all auth forms
  - Added direct municipal CSV export action with active loading state and toast feedback to `ComplaintManagement.jsx`
  - Smoothed page-in entrance animation in `index.css` (`from { opacity: 0.85; }`) eliminating washed-out frames during transitions and virtual-time execution
  - Hardened responsive screenshot runner (`a11y_responsive_runner.js`) with virtual-time budget preventing suspended layout captures
  - Achieved 100% test pass rate across 335 tests (221 backend, 88 frontend, 26 analytics) with 0 ESLint errors/warnings across 18 frontend test suites including `ComplaintDetails.test.jsx`

### Fixed
- Admin "Cases by department" chart was empty because it read the wrong field names
- Citizen dashboard totals counted only the six most recent complaints
- Login rate limit now applies only to failed `/api/auth/login` attempts (10 per 15 minutes); `/auth/me` no longer locks users out, and the SPA keeps the session on 429 or network errors
- `/api/departments` counts were multiplied by a double join; now computed with separate subqueries
- `schema.sql` now creates `revoked_tokens`; `reset.sql` drops it
- Migrations 007/008 no longer insert their own `schema_migrations` rows; migration 009 removes the duplicates and excludes WITHDRAWN from `overdue_complaints` and `ward_complaint_summary`
- `backup.js` writes ISO-8601 dates and resets SERIAL sequences, so backups restore
- Analytics overdue flag ignores WITHDRAWN complaints
- Creating a complaint with an unknown ward or category returns 400 instead of 500
- Assignment requires a SUBMITTED or ASSIGNED complaint and an active OFFICER, and no longer clears the department
- Monthly trend chart and slope exclude a partially elapsed newest month (annotated), instead of showing a false collapse; `monthly_series` flags it as `partial`
- Ward workload vs resolution scatter now reports n and a p-value, and is labelled exploratory when not significant at 5%
- Python `requirements.txt` pinned to the tested versions
- Interactive "Complaints Over Time" chart hides the in-progress month, matching the Python chart
- README: removed the static tests badge and placeholder CI badge, added the `npm run migrate` upgrade path

### Security
- JWT is accepted only from the Authorization header (no `?token=`); chart images are fetched as blobs
- Test-mode auth bypass keyed on command-line arguments removed (now NODE_TEST_CONTEXT or NODE_ENV=test, never in production)
- CSV export neutralizes spreadsheet formulas
- Citizen email and phone hidden from officers on complaints not assigned to them
- Password minimum raised to 8 characters
- CRITICAL priority (24-hour SLA) is staff-only: citizens get 422, admins can set priority when assigning and the deadline is recalculated
- Default JWT lifetime shortened from 7 days to 24 hours (`JWT_EXPIRES_IN`)
- Password-reset tokens and per-user session revocation are stored in PostgreSQL (migration 010); reset tokens are consumed atomically and survive restarts and multiple instances
- react-router-dom upgraded to 7.x (clears the production `npm audit` advisories)
- nginx: Content-Security-Policy, 6 MB upload limit, keep-alive upstream; Postgres and backend ports bound to 127.0.0.1
- `database/backups/` ignored by git; agent git rule no longer auto-pushes

### CI
- Backend job runs against a PostgreSQL 16 service, `npm audit`, migrations and seed; frontend job builds

## [1.1.0] — 2026-10-11

### Added
- Citizen complaint edit (PATCH /api/complaints/:id) for SUBMITTED complaints
- Citizen complaint withdrawal (POST /api/complaints/:id/withdraw) with WITHDRAWN status
- Email notifications on complaint status changes via emailService
- Unread notification count polling endpoint (GET /api/notifications/unread-count)
- Admin CSV export for all complaints (GET /api/analytics/export/complaints.csv)
- Notification badge auto-refresh (30-second polling in Navbar)
- Officer search/filter controls on AssignedComplaints page
- Character counters on complaint form title and description inputs
- Missing index on complaints.due_date for overdue query performance
- In-memory reference data cache (categories, wards, departments — 5-min TTL)
- ESLint and Prettier configuration for backend and frontend
- GitHub Actions CI pipeline (.github/workflows/ci.yml)
- CONTRIBUTING.md and CHANGELOG.md
- seed.json for reliable memory fallback (replaces brittle SQL regex parser)

### Fixed
- Analytics Docker container no longer blocks on main.py before uvicorn starts
- Hardcoded Pune coordinates (18.5204, 73.8567) replaced with configurable fallback
- Rate limiter default corrected from 1000 to 200 req/15min
- Admin dispute notification now uses batch INSERT instead of per-admin loop

### Changed
- VALID_TRANSITIONS updated to include WITHDRAWN as terminal state
- WITHDRAWN status added to database CHECK constraints (migration 008)

## [1.0.0] — 2026-10-09

### Initial Release
- Full municipal complaint lifecycle (SUBMITTED → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED)
- Three-role RBAC: CITIZEN, OFFICER, ADMIN
- JWT authentication with PostgreSQL token revocation table
- Python analytics pipeline: 8 Seaborn charts + FastAPI
- 6 PostgreSQL analytical views
- Interactive Recharts dashboard with Python PNG toggle
- Geographic Leaflet maps with SLA-colored complaint pins
- Citizen GPS pin picker + photo upload with magic-byte validation
- Docker Compose 4-service deployment
- Render.com IaC blueprint

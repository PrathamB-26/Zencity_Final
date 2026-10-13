# Changelog

All notable changes to ZenCity are documented here.
Format: [Semantic Version] — YYYY-MM-DD

## [Unreleased]

### Changed
- Front end redesigned around a "complaint register" look: signboard blue, lane-marking yellow, Archivo + Public Sans (self-hosted), a road-centreline progress line for complaint status, sentence-case copy, no numbered or all-caps labels
- Dark mode (follows the OS, switchable from the top bar, remembered per browser, applied before first paint); charts and the map follow the theme
- Citizen-facing landing page copy; admin dashboard summary replaces eight identical tiles; complaint tables are single-line with fewer columns
- Design tokens and rationale documented in `docs/UI_REDESIGN.md`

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

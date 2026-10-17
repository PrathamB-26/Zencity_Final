# ZenCity — Improvement Roadmap Implementation Prompt

> Paste everything below the line into an AI coding agent (Claude Code, Cursor, Copilot Agent, etc.) that has access to this repository. It is self-contained: every task names the exact files, the defect, the required change, and how to prove it is done.

---

## ROLE

Act as a Senior Full-Stack Engineer, Database Engineer, Security Engineer and QA Engineer working on **ZenCity**, a municipal complaint management and analytics platform:

- `frontend/` — React 18, Vite 6, React Router 7, Tailwind 3, Recharts, Leaflet, axios (`src/services/api.js`), auth in `src/context/AuthContext.jsx`
- `backend/` — Express 4, raw `pg` pool (`config/db.js`), JWT (`config/jwt.js`, `middleware/auth.js`, `services/tokenService.js`), Multer (`middleware/upload.js`), routes → controllers (no service layer yet)
- `database/` — PostgreSQL 16 schema (`schema.sql`), views (`views.sql`), seed (`seed.sql`), migrations `migrations/001…010`
- `data_visualization/` — FastAPI + Pandas/Seaborn analytics service (`api.py`, `main.py`)
- Deployment: `docker-compose.yml` (+ `.dev.yml`, `.prod.yml`), `frontend/nginx.conf`, `render.yaml`, CI in `.github/workflows/ci.yml`

Your job is to implement the improvement roadmap below **phase by phase**, safely, with evidence.

---

## GLOBAL RULES (apply to every phase)

1. **Read before editing.** Open every file you change and the code that calls it. Do not assume behaviour from names.
2. **One phase at a time.** Finish, verify and report a phase before starting the next. Stop and report after each phase; wait for approval before continuing.
3. **Smallest correct change.** Do not rewrite working code. Do not introduce new frameworks, ORMs, microservices, queues, Redis, Kubernetes, or AI features unless the task explicitly says so.
4. **Keep what is good.** Do NOT change: the PostgreSQL schema design philosophy, raw parameterized SQL (no ORM), the `BEGIN … SELECT … FOR UPDATE … COMMIT` transaction pattern, the live role/is_active check in `middleware/auth.js`, upload magic-byte validation, the analytics circuit breaker, the frontend design-token system (`src/styles/tokens.css`).
5. **Every SQL statement stays parameterized.** Never interpolate user input into SQL.
6. **Schema changes go through a new migration** (`database/migrations/011_*.sql`, `012_*.sql`, …) AND are mirrored into `database/schema.sql` / `views.sql` so a fresh install matches a migrated one. Never edit an already-applied migration.
7. **Match the surrounding code style**: same naming, response shape `{ success, message, ... }`, comment density and idioms.
8. **Tests prove the fix.** For every bug fix, add or update a test that fails before the fix and passes after. Prefer real behaviour tests over tests that grep source files.
9. **Verification commands per phase** (run all, report exact pass/fail counts and any failure output):
   - `cd backend && npm run lint && npm test` (with and without `RATE_LIMIT_DISABLED=true`)
   - `cd frontend && npm run lint && npm test && npm run build`
   - `cd data_visualization && python -m pytest test_api_baseline.py -v` (when Python is touched)
   - If PostgreSQL is available: `cd backend && npm run migrate && npm run seed` on a fresh DB first, so tests exercise the real SQL path.
10. **Never fabricate results.** If a command cannot run (no PostgreSQL, no Docker, no network), say so explicitly and state what remains unverified.
11. **Docs follow code.** If behaviour changes, update `README.md`, `SECURITY.md`, `DEPLOYMENT.md` and `CHANGELOG.md` in the same phase.
12. **Commits:** one commit per logical fix, conventional-commit messages (`fix(auth): …`, `refactor(complaints): …`). Do not push, force-push, or change branches unless asked.
13. **Secrets:** never commit real secrets; never print values from `.env` files.

---

## PHASE 1 — CRITICAL FIXES (security, broken flows, data integrity, deploy)

### 1.1 Expired/invalid session leaves the UI stuck
- **Defect:** `backend/middleware/auth.js` returns **403** for an invalid or expired JWT (inside `verifyToken` callback). `frontend/src/services/api.js` response interceptor only clears the session on **401**. After the 24 h token expires every call fails and the user is never logged out.
- **Change:** return **401** for invalid/expired tokens (keep 403 for "deactivated account" and role failures). Keep the interceptor's login-request exclusion. Make the interceptor also clear session and redirect when the 401 occurs; avoid redirect loops when already on `/login`.
- **Update tests** that currently expect 403 for bad tokens (search `backend/tests` and `frontend/src/__tests__`).
- **Done when:** a request with an expired token returns 401; the frontend redirects to `/login` and clears `zencity_token` / `zencity_user`; a deactivated user still gets 403.

### 1.2 Public complaint docket is enumerable and over-exposed
- **Defect:** `GET /api/complaints/public/:id` (`backend/routes/complaintRoutes.js`, `getPublicDocket` in `backend/controllers/complaintController.js`) needs no auth, uses sequential integer IDs, and returns description, image path, exact latitude/longitude, location text and officer name. Anyone can walk IDs 1…N.
- **Change:**
  1. New migration adds `complaints.tracking_code VARCHAR(16) UNIQUE NOT NULL` — a random, unguessable code (e.g. 10 chars Crockford base32 from `crypto.randomBytes`), backfilled for existing rows, generated in `createComplaint`.
  2. Public route becomes `GET /api/complaints/public/:trackingCode`; integer lookup is removed from the public route.
  3. Public payload contains only: tracking code, title, category, ward/zone, department, status, priority, created/due/resolved dates, and status history (status, timestamp, changer role — no remarks that may contain PII). Remove description, image, exact coordinates, location_text, officer name; optionally return coordinates rounded to 3 decimals (~100 m).
  4. Return the tracking code in the create response and show it to the citizen in `ReportProblem.jsx` success state and in `ComplaintDetails.jsx` for the owner.
  5. Update `frontend/src/pages/citizen/TrackComplaint.jsx`, `ComplaintDetails.jsx` (public fallback path), `services/api.js`, Swagger (`backend/swagger.js`), and seed/`seed.json` if needed.
- **Done when:** `/public/1` no longer returns data; a valid tracking code returns only the allowed fields; tests cover both.

### 1.3 "Production" Docker Compose seeds demo accounts (`password123` admin)
- **Defect:** `docker-compose.yml` mounts `database/seed.sql` into `/docker-entrypoint-initdb.d/` while running the backend with `NODE_ENV=production`. Every fresh production DB contains `admin@zencity.local / password123`. It also overrides rate limits to `RATE_LIMIT_MAX=5000`, `AUTH_RATE_LIMIT_MAX=100`.
- **Change:** move the `seed.sql` mount to `docker-compose.dev.yml` only. Make production defaults match code defaults (200 general, 10 auth) or remove the overrides. Document how to create the first admin in production (add a small `backend/scripts/create-admin.js` that reads email/password from env or args and bcrypt-hashes it).
- **Done when:** `docker compose config` for the base file has no seed mount; dev override still seeds; DEPLOYMENT.md explains first-admin creation.

### 1.4 Render blueprint is not functional as written
- **Defects in `render.yaml`:**
  - backend `buildCommand` runs `npm run seed` while `NODE_ENV=production`; `backend/scripts/seed.js` throws without `ALLOW_PRODUCTION_SEED=true` → build exits 1.
  - `PYTHON_API_URL` and `VITE_API_URL` use `property: host` → a bare hostname with no scheme, port or `/api`.
  - `CLIENT_URL` is not set → production CORS (`backend/server.js` `getAllowedOrigins`) only allows localhost.
  - Uploads live on ephemeral disk.
- **Change:** decide explicitly whether the hosted demo is seeded (if yes, set `ALLOW_PRODUCTION_SEED=true` on the demo service and say in README that it is a demo); use `property: hostport` (or `RENDER_EXTERNAL_URL`-based values) and build full URLs (`http://<hostport>` for internal Python, `https://<backend>.onrender.com/api` for the SPA); set `CLIENT_URL` to the frontend URL; add a comment about ephemeral uploads (fixed properly in Phase 6).
- **Done when:** every env var resolves to a valid absolute URL; the blueprint is consistent with `server.js`, `analyticsController.js` and `frontend/src/services/api.js`. State clearly that the live deploy itself could not be tested unless you actually tested it.

### 1.5 CI backend job fails under its own environment
- **Defect:** `.github/workflows/ci.yml` sets `RATE_LIMIT_DISABLED: 'true'` for `npm test`; the test "General API requests receive rate limit headers" in `backend/tests/backend_robustness.test.js` fails when that variable is set (verified locally).
- **Change:** make the rate-limit test independent of the ambient env (save, delete and restore `process.env.RATE_LIMIT_DISABLED` around it, or build the app in that test with the limiter enabled) — or remove the variable from CI if no other test needs it. Do not weaken the assertion.
- **Done when:** `npm test` passes both with and without `RATE_LIMIT_DISABLED=true`.

### 1.6 Complaint lifecycle integrity
In `backend/controllers/complaintController.js`:
- **Admin bypasses the state machine completely** (`if (!allowed.includes(newStatus) && role !== 'ADMIN')`). Replace with an explicit `ADMIN_OVERRIDE_TRANSITIONS` map (e.g. allow reopen RESOLVED/CLOSED → IN_PROGRESS, allow REJECTED → SUBMITTED) and require non-empty remarks for any override. Everything else must follow `VALID_TRANSITIONS`.
- **`resolved_at` is not cleared on reopen.** When the new status is not RESOLVED/CLOSED, set `resolved_at = NULL`.
- **Assignment can leave ASSIGNED with no officer** (`assignComplaint` with only `department_id` sets `assigned_officer_id = NULL, status = 'ASSIGNED'`). Either require an officer to move to ASSIGNED, or keep status SUBMITTED when only the department changes. Pick one, document it.
- **Officer/department mismatch:** reject (422) assigning an officer whose `department_id` differs from the target department, unless the department is being changed to the officer's department.
- Apply the same rules to the in-memory branch for now (it is removed in Phase 2).
- **Done when:** tests cover: illegal admin jump rejected; reopen clears `resolved_at`; department-only assign does not create an officer-less ASSIGNED row; mismatched officer rejected.

**Phase 1 report:** list each fix, files changed, tests added, verification output, and anything not verifiable.

---

## PHASE 2 — CORE ENGINEERING (architecture, code quality, API)

### 2.1 Remove the in-memory fallback database
- **Defect:** every controller has a PostgreSQL branch and an in-memory branch; `backend/config/db.js` regex-parses `seed.sql` / loads `seed.json`. Behaviour already diverges (memory withdraw writes no history, memory IDs use `length + 1` and collide, notification text differs).
- **Change:** delete the memory branches, `loadMemorySeed`, `getMemoryDb`, `databaseGuard` demo-mode headers, `isMemoryFallbackAllowed`, `_setPostgresAvailableForTesting`, and `database/seed.json` if unused elsewhere. The API returns 503 when PostgreSQL is down. Do the same for the Python `parse_seed_sql` fallback in `data_visualization/database/db_connection.py` (keep it only if the Python tests genuinely require it; if so, isolate it to tests).
- Tests must run against real PostgreSQL (CI already provides it). For local runs, document `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres`.
- **Done when:** no `isPostgresAvailable()` branching remains in controllers; backend tests pass against PostgreSQL; README "resilient fallback parser" claims are removed.

### 2.2 Introduce a thin service/repository layer for complaints
- Create `backend/services/complaintService.js` (state machine, due-date calculation, notification + history writes, email side-effects) and `backend/repositories/complaintRepository.js` (the shared joined SELECT currently copy-pasted in list/detail/export, plus insert/update helpers).
- Add `backend/db/withTransaction.js`: `withTransaction(async (client) => …)` handling BEGIN/COMMIT/ROLLBACK/release.
- Controllers become: parse + validate input → call service → map result to HTTP.
- Do not change the HTTP contract (paths, response shapes) except where Phase 1 changed it.

### 2.3 Consistent error handling and validation
- Add `backend/middleware/asyncHandler.js` (or upgrade to Express 5 if every test passes) so handlers stop repeating try/catch; `forgotPassword` currently has no try/catch at all.
- Add a small schema validator (zod or joi — choose one, justify it) per route for body/query/params. Rules must match between create and edit (title 3–200, description 5–2000, etc.).
- Standardise status codes: 400 malformed input, 401 unauthenticated, 403 forbidden, 404 not found, 409 state conflict, 422 validation failure. Document them in `backend/swagger.js`.

### 2.4 Single officer-visibility rule
- Today: list shows only assigned complaints, detail and map also show same-department complaints. Create one `scopeForUser(user)` helper (SQL fragment + params) used by list, detail, map, and export. Choose the rule (recommend: officers see assigned + own department; contact details only for assigned — keep `maskCitizenContact`). Update README to match.

### 2.5 Data model clean-ups (via new migrations)
- Disputes: replace the `remarks LIKE 'Citizen dispute:%'` convention with `complaints.disputed_at TIMESTAMPTZ` (or a `complaint_disputes` table). Backfill from history.
- Edit audit: complaint edits (`updateComplaint`) write a history/audit row; enforce create-time validation on edit; delete the replaced image file.
- Notification on withdraw for the assigned officer.
- Officer demotion/deactivation (`userController.updateUserStatus`): call `revokeAllUserSessions` (already imported, unused) and unassign or flag that officer's open complaints.

### 2.6 Dead code and duplication removal
- Delete the legacy JWT password-reset path (`authController.js` `jwtResetToken` signing and `verifyToken` branch in `resetPassword`; `tokenService.consumePasswordResetToken` JWT fallback). The hashed random token is the only reset mechanism.
- Keep one CSV export endpoint (`exportData` vs `exportComplaintsCSV` in `analyticsController.js`); update the frontend caller.
- Remove the `execFile('python main.py')` fallback from `refreshAnalytics`; rely on the analytics service and return 503 when it is down.
- Remove `swagger-jsdoc` and backend `axios` if unused; remove `frontend/src/components/ProtectedRoute.jsx` re-export (import from the real location); remove duplicate migration runner (`database/migrate.js` vs `backend/scripts/migrate.js` — keep one).
- Login: compare password before revealing `is_active`; run a dummy bcrypt compare when the email is unknown (timing-safe enumeration defence).

**Phase 2 report:** lines of code removed, new module boundaries, contract changes (should be none beyond Phase 1), verification output.

---

## PHASE 3 — UX / UI

- **Account management:** `POST /api/auth/change-password` (requires current password, revokes other sessions) and `PATCH /api/auth/me` (name, phone). Wire `frontend/src/pages/citizen/ProfilePage.jsx`; stop linking "Change password" to forgot-password.
- **Clear access states:** in `ComplaintDetails.jsx`, a 403/404 for an authenticated user shows an explicit "not available to your account" state instead of silently falling back to the public docket.
- **Settings page:** `frontend/src/pages/admin/SettingsPage.jsx` hardcodes localhost endpoints and demo passwords; render that content only when `import.meta.env.DEV`; in production show real environment info or remove the page.
- **Route de-duplication:** collapse `/profile`, `/settings`, `/notifications` and role-prefixed duplicates in `App.jsx` into one canonical path each with redirects.
- **Tracking code UX:** copy button and QR/shareable link for the citizen's tracking code.
- **Accessibility pass:** keyboard order, focus return after modal close, contrast in both themes, form error association (`aria-describedby`). Fix what you find; report what you checked.
- **Done when:** frontend tests cover change-password form, forbidden-complaint state and dev-only Settings rendering.

---

## PHASE 4 — PERFORMANCE

- **Auth query load:** each authenticated request runs revoked-token lookup + session-revocation lookup + user lookup. Add a short-TTL (≈30 s) in-process cache keyed by userId for the user row and revocation timestamp, invalidated on logout, password change, role/status change. Measure before/after with `backend/tests/performance_benchmark_runner.js`.
- **Revocation memory:** prune the `revokedTokens` Set in `tokenService.js` during the 6-hour cleanup (store expiry alongside the hash).
- **Analytics generation lock:** prevent `/api/analytics/refresh` and the 30-minute background job in `data_visualization/api.py` from generating concurrently (a `threading.Lock`).
- **Headers:** admin-only chart PNGs use `Cache-Control: private, max-age=300`.
- **Notification polling:** keep 30 s polling but pause when the tab is hidden (`document.visibilityState`).
- **Evidence:** add an `EXPLAIN ANALYZE` appendix (`docs/QUERY_PERFORMANCE.md`) for list, search (trigram), map bounding and the main views, before/after any index change.

---

## PHASE 5 — TESTING

- Backend integration tests run only against real PostgreSQL (CI service or Testcontainers). Remove tests that only exercised the deleted memory path.
- Unit tests for the state machine, admin overrides, due-date calculation and scope helper — **imported from the real modules** (delete `frontend/src/__tests__/complaintController.unit.test.js`, which re-defines constants).
- Replace source-grepping tests in `frontend/tests/frontend_reliability.test.js` with behaviour tests or delete them (one asserts a 6-char password rule while the backend requires 8).
- Add Playwright E2E (`e2e/`) for: citizen files complaint → admin assigns → officer resolves → citizen rates (auto-close); citizen dispute; expired session redirects to login; public tracking by code.
- Security tests: tracking-code enumeration returns 404, IDOR on complaint detail/edit/withdraw/feedback, role escalation via `PATCH /api/users/:id` by non-admin.
- Python: tests for each analysis module's output shape on a small fixture dataset.
- Add E2E and Python jobs to `.github/workflows/ci.yml`; CI must be green.

---

## PHASE 6 — DEVOPS

- **Uploads:** move complaint images to object storage (S3-compatible, e.g. Cloudflare R2 / Render disk / MinIO in Compose) behind a small storage adapter; serve via authorised route or signed URLs instead of the public `/uploads` static mount in `server.js`. Keep magic-byte validation.
- **Background jobs:** the SLA escalation and token cleanup `setInterval`s in `server.js` run in every API instance. Move them to a single scheduler (`backend/jobs/` run by one process, or pg_cron) with an advisory lock (`pg_try_advisory_lock`) so only one instance executes. Also escalate overdue complaints that have **no** assigned officer to admins.
- **Coupling:** the backend reads `../data_visualization/charts` from disk; always fetch charts/JSON from the analytics service so the containers do not need a shared filesystem.
- **Observability:** structured JSON logs (include `req_id`), error tracking (Sentry or equivalent, optional via env), and a `/health` that reports DB + analytics reachability without leaking internals in production.
- **Repo hygiene:** gitignore generated `data_visualization/charts/*.png` and `dashboard_data/analytics_output.json` (keep a small committed sample only if the UI fallback needs it); move root `screenshot_*.png` to `docs/screenshots/`; remove untracked tool output from the repo root.
- **CI:** build Docker images in CI; add a real CI badge to README.
- **Rollback:** document tagged images + `npm run migrate:status` + backup/restore procedure in `DEPLOYMENT.md`.

---

## PHASE 7 — HIGH-VALUE FEATURES (only these)

1. **Resolution proof:** officer must attach a photo and remark when moving to RESOLVED; shown to the citizen and used during disputes.
2. **Nearby duplicate detection:** when a citizen files, query open complaints in the same category within ~100 m and last 14 days (bounding box + haversine in SQL); offer "this looks like #… — follow it instead". Good DBMS showcase; no PostGIS required.
3. **Public transparency page:** aggregate-only stats (by ward/category/status, median resolution time) from existing views — no individual complaints.

Each feature: migration (if any), service logic, API, UI, tests, docs. Do not add anything else without asking.

---

## PHASE 8 — PRODUCTION POLISH & DOCUMENTATION

- **README accuracy:** fix every claim that does not match code — auth limiter value, `token_blacklist` → `revoked_tokens`, reset-token TTL (15 min), officer visibility rule, fallback behaviour, "production-grade"/"zero-trust"/"100%" marketing language. Every claim must be checkable in code.
- **Architecture docs:** ER diagram (Mermaid in `docs/DATABASE.md`), normalization notes (3NF; justify `complaints.department_id` denormalization), state-machine diagram, request-flow diagram.
- **API docs:** Swagger reflects final routes, status codes and the tracking-code public endpoint.
- **Academic appendix:** DBMS concepts table with file links, `EXPLAIN ANALYZE` evidence, design-decision log (why raw SQL, why views, why a separate Python service).
- **CHANGELOG:** one entry per phase.
- Final full verification run across backend, frontend, Python and E2E; report results.

---

## OUTPUT FORMAT AFTER EACH PHASE

```
## Phase N — <name> — COMPLETE / PARTIAL

### Changes
| Task | Files | Summary |

### Tests added/updated
- …

### Verification
- backend lint: … | backend tests: X pass / Y fail / Z skipped (with and without RATE_LIMIT_DISABLED)
- frontend lint/tests/build: …
- python tests: …
- e2e: …

### Not verified / risks
- …

### Migrations added
- 0NN_<name>.sql — what it does, backfill notes, rollback notes

### Next phase preview
- …
```

Stop after each phase report and wait for approval.

---

## DEFINITION OF DONE (whole roadmap)

- No in-memory data path; one source of truth (PostgreSQL).
- Expired sessions log out cleanly; public tracking uses unguessable codes and exposes no PII.
- No demo credentials in any production configuration.
- Lifecycle data (`status`, `resolved_at`, assignment) is always consistent; every mutation leaves an audit row.
- CI green on lint, backend (real PostgreSQL), frontend, Python and E2E.
- Deploy configs (Compose, Render) produce a working system from scratch.
- Documentation matches the code exactly.

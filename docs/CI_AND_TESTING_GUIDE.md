# ZenCity Continuous Integration & Testing Strategy Guide

---

## 1. Overview & Testing Architecture

Tests check behaviour against a real PostgreSQL 16; there is no in-memory database. They are grouped by how much of the system each one exercises:

1. **Unit tests**: pure business rules imported from the modules the API uses: the state machine, admin overrides, `resolved_at` bookkeeping, SLA due dates and the visibility scope (`backend/tests/complaint_rules.unit.test.js`). The Python analysis modules are tested on a small hand-checkable dataset (`data_visualization/test_analysis_modules.py`).
2. **API integration tests**: HTTP requests against the Express app with a migrated, seeded database (`backend/tests/*.test.js`), including security regressions for IDOR, privilege escalation and tracking-code guessing (`security_idor.test.js`).
3. **Component tests**: React components rendered with Testing Library in jsdom (`frontend/src/__tests__`). They test what users can see and do, not source text.
4. **End-to-end tests**: Playwright drives the real UI in Chromium against the real API (`e2e/tests`). It covers the full complaint lifecycle, disputes, expired and revoked sessions, public tracking, and phone-width layout.
5. **Latency budgets**: wall-clock performance checks (`backend/tests/perf`), run on their own after the main suite so parallel test files don't skew the timings.

---

## 2. Test Execution Matrix

| Test Layer | Command | Needs | Scope |
| :--- | :--- | :--- | :--- |
| Backend unit + API integration | `npm run test:backend` | Migrated + seeded PostgreSQL | Auth, sessions, lifecycle, validation, scope, IDOR, uploads, analytics proxy |
| Backend latency budgets | `npm run test:perf` | Same database, run alone | Concurrency and latency targets, cache headers, index presence |
| Frontend components | `npm run test:frontend` | Nothing | Pages, forms, routing, accessibility behaviour, app shell |
| Python analytics | `npm run test:analytics` | Seeded PostgreSQL | Module outputs on a fixture, API endpoints, refresh lock, strict JSON |
| End-to-end | `npm run test:e2e` | Seeded PostgreSQL; `cd e2e && npm ci && npx playwright install chromium` once | Real browser flows; starts its own API (port 5055) and Vite (5175) |
| Live API runners | `npm run test:integration`, `test:security`, `test:analytics-verify` | A running stack | Scripted checks against a deployed or local stack |

Database settings come from `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` and `DB_PASSWORD`. Prepare a fresh database with `npm run migrate && npm run seed` from `backend/` (or `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres`).

---

## 3. GitHub Actions CI/CD Pipeline

The workflow in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs on pushes to `main` and `develop` and on pull requests to `main`.

### Pipeline Jobs

```mermaid
graph TD
    A[Push / PR] --> B[backend-tests]
    A --> E[e2e-tests]
    A --> C[frontend-tests]
    A --> D[analytics-tests]
    A --> L[lint]

    subgraph B [Backend]
        B1[PostgreSQL 16 service] --> B2[npm ci + npm audit]
        B2 --> B3[migrate + seed]
        B3 --> B4[npm test]
        B4 --> B5[npm run test:perf]
    end

    subgraph E [End-to-end]
        E1[PostgreSQL 16 service] --> E2[npm ci backend, frontend, e2e]
        E2 --> E3[playwright install chromium]
        E3 --> E4[migrate + seed]
        E4 --> E5[playwright test; report uploaded on failure]
    end

    subgraph C [Frontend]
        C1[npm ci] --> C2[vitest] --> C3[vite build]
    end

    subgraph D [Analytics]
        D1[PostgreSQL 16 service] --> D2[load schema, views, seed]
        D2 --> D3[pip install] --> D4[pytest]
    end
```
### Deterministic Service Container Configuration

The `backend-tests`, `e2e-tests` and `analytics-tests` jobs each provision an ephemeral PostgreSQL container and wait for it to be healthy:

```yaml
services:
  postgres:
    image: postgres:16-alpine
    env:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
      POSTGRES_DB: zencity_db
    ports:
      - 5432:5432
    options: >-
      --health-cmd "pg_isready -U postgres"
      --health-interval 5s
      --health-timeout 5s
      --health-retries 10
```

---

## 4. Local Pre-Commit & Continuous Integration Verification

Developers and CI runners can execute the full pre-commit pipeline locally using a single command:

```bash
npm run verify:ci
```

### Output Example
```text
================================================================
   ZenCity Continuous Integration & Pre-Commit Verification
================================================================

[STAGE 1] Configuration & Secret Hygiene Audit...
>>> [PASSED] Configuration & Secret Hygiene Audit in 0.01s

[STAGE 2] Unified Multi-Service Test Suite (run_all_tests.js)...
>>> [PASSED] Unified Multi-Service Test Suite (run_all_tests.js) in 40.97s

[STAGE 3] Live API Integration & Workflow Verification...
>>> [PASSED] Live API Integration & Workflow Verification in 1.50s

[STAGE 4] Automated Security & RBAC Audit...
>>> [PASSED] Automated Security & RBAC Audit in 0.54s

[STAGE 5] Frontend Production Distribution Build (Vite)...
>>> [PASSED] Frontend Production Distribution Build (Vite) in 10.10s

================================================================
                  CI VERIFICATION SUMMARY
================================================================
[PASS] Configuration & Secret Hygiene Audit                    (0.01s)
[PASS] Unified Multi-Service Test Suite (run_all_tests.js)     (40.97s)
[PASS] Live API Integration & Workflow Verification            (1.50s)
[PASS] Automated Security & RBAC Audit                         (0.54s)
[PASS] Frontend Production Distribution Build (Vite)           (10.10s)
================================================================
Total Stages: 5 | Passed: 5 | Failed: 0

[CI SUCCESS] All pipeline stages verified. Ready for commit/deployment.
```

---

## 5. Anti-Flake Engineering Practices

To guarantee deterministic test execution across Windows, Linux, macOS, Docker containers, and CI runners, the platform enforces:

1. **Non-Interactive Matplotlib Backend:** `matplotlib.use('Agg')` is explicitly invoked before `matplotlib.pyplot` in all Python scripts and test suites, preventing `_tkinter.TclError` in headless CI environments.
2. **SQLAlchemy Connection Pre-Ping:** `create_engine(..., pool_pre_ping=True)` ensures stale connections are recycled before executing analytical queries.
3. **Database Test Isolation:** Dedicated tests utilize fresh disposable databases (`zencity_disposable_lifecycle_test_db`) or wrap operations in transactions, leaving shared state unaltered.
4. **Platform-Independent Binary Resolvers:** Scripts dynamically detect whether to invoke Windows binaries (`npm.cmd`, `.venv\Scripts\python.exe`) or POSIX binaries (`npm`, `.venv/bin/python`).
5. **One Data Path:** There is no in-memory or seed-file fallback. Backend and analytics tests run against a real PostgreSQL loaded with the seed data (CI provides a PostgreSQL 16 service for both jobs).
6. **Isolated Latency Budgets:** Wall-clock assertions live in `backend/tests/perf` and run alone (`npm run test:perf`, `--test-concurrency=1`) after the main suite, which runs many files in parallel and would otherwise measure CPU contention rather than the code.
7. **Independent E2E Data:** Each end-to-end flow registers its own citizen and creates its own complaints, so specs don't depend on each other or on seeded complaint states. They run serially (one worker) because they share one database.
8. **Behaviour Over Source Text:** Application code is tested through what it does (responses, rendered UI, database rows), not by searching its source. File-content checks remain only for configuration that has no runtime to exercise: `index.html`, Docker Compose files, migrations and the seed.

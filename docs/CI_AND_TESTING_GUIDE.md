# ZenCity Continuous Integration & Testing Strategy Guide

---

## 1. Overview & Testing Architecture

ZenCity employs a multi-tiered, defense-in-depth verification strategy spanning three distinct technological tiers:
1. **Node.js Express Backend:** Identity, RBAC, SLA calculations, database transactions, 3NF integrity, magic-byte upload validation, rate limiting, and circuit-breaker telemetry.
2. **React + Vite Frontend:** WAI-ARIA accessibility, error boundary crash isolation, live offline status detection, responsive overflow data tables, client validation, and code-split production bundles.
3. **Python FastAPI Analytics Engine:** Mathematical KPI invariants, SQLAlchemy connection pool pre-pinging, fail-closed database guards, safe string parsing, headless Matplotlib (`Agg`) chart rendering, and automated image delivery.

---

## 2. Test Execution Matrix

| Test Layer | Command | Location | Tests / Scenarios | Scope |
| :--- | :--- | :--- | :--- | :--- |
| **Unified Multi-Service Suite** | `npm test` | Workspace Root | **245 tests** | Runs Backend, Frontend, and Python suites sequentially with aggregate reporting. |
| **Backend Integration & Unit** | `npm run test:backend` | `backend/` | **198 tests** | Native Node.js test runner suites covering auth, state transitions, SLAs, validation, and disposable DB lifecycle. |
| **Frontend Reliability & A11y** | `npm run test:frontend` | `frontend/` | **23 tests** | Semantic HTML, error boundaries, offline banner, 12 responsive table views, ARIA roles, and production bundles. |
| **Python Analytics Suite** | `npm run test:analytics` | `data_visualization/` | **24 tests** | Pytest validating KPI invariants, pool pre-ping, fail-closed handling, empty dataset resilience, and safe ward parsing. |
| **Live API Integration Runner** | `npm run test:integration` | Workspace Root | **53 scenarios** | End-to-end HTTP request testing across all user roles (Citizen, Officer, Admin), permissions, and mutations. |
| **Automated Security Audit** | `npm run test:security` | Workspace Root | **11 tests** | Automated vulnerability scanner: JWT tampering, vertical/horizontal privilege escalation, SQLi, stored XSS, and security headers. |
| **Analytics Verification Runner** | `npm run test:analytics-verify` | Workspace Root | **7 tests** | Validates generated chart PNGs, FastAPI endpoints, circuit breaker telemetry, and Express proxying. |
| **Complete CI Pipeline Check** | `npm run verify:ci` | Workspace Root | **5 stages** | Full pre-commit & CI simulation: secrets audit, unified tests, API runner, security audit, and Vite production build. |

---

## 3. GitHub Actions CI/CD Pipeline

The automated CI workflow is defined in [`.github/workflows/ci.yml`](file:///d:/Data%20Visulalization%20Project/Zencity-main/.github/workflows/ci.yml) and runs on all pushes and pull requests to `main` and `master`.

### Pipeline Jobs

```mermaid
graph TD
    A[Push / PR Trigger] --> B[backend-test]
    A --> C[frontend-build]
    A --> D[analytics-test]
    A --> E[container-validation]
    
    subgraph B [Backend Test Job]
        B1[Postgres 15 Service Container] --> B2[npm ci & npm audit]
        B2 --> B3[npm run migrate & seed]
        B3 --> B4[npm test - 198 Tests]
    end

    subgraph C [Frontend Build Job]
        C1[Node 20 Setup] --> C2[npm ci]
        C2 --> C3[npm test - 23 Tests]
        C3 --> C4[npm run build - Vite Bundle]
    end

    subgraph D [Analytics Test Job]
        D1[Python 3.11 Setup] --> D2[pip install -r requirements.txt]
        D2 --> D3[compileall syntax check]
        D3 --> D4[pytest - 24 Tests]
    end

    subgraph E [Container Validation Job]
        E1[Docker Compose config check] --> E2[Docker build context validation]
    end
```

### Deterministic Service Container Configuration

To eliminate environment flake, the `backend-test` job in GitHub Actions provisions an ephemeral, healthy PostgreSQL container:

```yaml
services:
  postgres:
    image: postgres:15-alpine
    env:
      POSTGRES_DB: zencity_db
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgrespassword
    ports:
      - 5432:5432
    options: >-
      --health-cmd pg_isready
      --health-interval 5s
      --health-timeout 5s
      --health-retries 5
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

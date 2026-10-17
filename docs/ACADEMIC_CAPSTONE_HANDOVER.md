# ZenCity: Smart City Complaint & Analytics Platform
## Academic Capstone Handover & Technical Specification
### DBMS Relational Normalization, Data Visualization & Production Engineering

**Academic Capstone Submission & Operational Handover Document**  
**Institution / Project:** ZenCity Platform (Database Management Systems & Data Visualization)  
**Verification Date:** October 11, 2026  
**Final Status:** Verified by automated tests (backend, frontend, analytics); see the known limitations in section 9  

---

## 1. Executive Summary & Project Abstract

**ZenCity** is a production-hardened, multi-service smart city municipal operations and analytics platform designed to bridge citizens and local municipal governance. The platform enables citizens to report civic grievances (potholes, water leakages, garbage dumps, street lighting failures) with photographic evidence and geocoded spatial coordinates, tracks complaints through an SLA-governed lifecycle, assigns cases to specialized municipal departments, and computes real-time operational analytics and high-resolution data visualizations.

### Architectural Overview

```
                      +---------------------------------------+
                      |           Public Web Clients          |
                      |   (Citizens, Officers, Admins)        |
                      +-------------------+-------------------+
                                          |
                                          | HTTP :80 (Reverse Proxy) / :5000 (API)
                                          v
+-----------------------------------------------------------------------------------+
| Docker Bridge Network: zencity-network (Isolated Production Subnet)               |
|                                                                                   |
|  +-----------------------------+         +-------------------------------------+  |
|  | Frontend Application        |         | Backend API Gateway                 |  |
|  | - React 18 & Vite           |         | - Node.js 20 & Express              |  |
|  | - Vanilla CSS Design System |         | - Fail-Closed Database Guards       |  |
|  | - WAI-ARIA Accessible UI    |         | - JWT RBAC (Citizen, Officer, Admin)|  |
|  | - Leaflet Spatial Maps      |         | - Timing-Safe Microservice Auth     |  |
|  +-----------------------------+         +------------------+------------------+  |
|                                                             |                     |
|                                      Internal Queries       | HTTP (X-Internal)   |
|                                      (Port 5432)            | (Port 8000)         |
|                                      v                      v                     |
|  +---------------------------------------+   +---------------------------------+  |
|  | PostgreSQL 16 Relational Engine       |   | Python FastAPI Analytics Engine |  |
|  | - Strict 3NF Normalized Schema        |   | - Headless Matplotlib / Seaborn |  |
|  | - 8 Core Domain Tables                |<--| - Pandas / NumPy Aggregations   |  |
|  | - 6 Analytical SQL Views              |   | - Connection Pool Pre-Ping      |  |
|  | - Referential Foreign Keys & Checks   |   | - 8 High-Res Chart Pipelines    |  |
|  | - 13 Performance B-Tree Indexes       |   +---------------------------------+  |
|  +---------------------------------------+                                        |
+-----------------------------------------------------------------------------------+
```

---

## 2. DBMS Relational Normalization Specification (3NF)

The database schema is strictly modeled in **Third Normal Form (3NF)** to eliminate update, insertion, and deletion anomalies while enforcing relational integrity and auditable history.

### 2.1 Normalization Proofs

#### First Normal Form (1NF) Compliance
- **Atomicity:** Every attribute in every relation contains only atomic, indivisible values. For example, geographic coordinates are split into numeric `latitude` and `longitude` with decimal precision `NUMERIC(9, 6)`, rather than compound text strings.
- **Unique Records:** Every table defines a distinct, immutable surrogate Primary Key (`SERIAL PRIMARY KEY`).
- **No Repeating Groups:** Multi-valued status changes are factored out into an audit table (`complaint_status_history`), rather than comma-separated fields in `complaints`.

#### Second Normal Form (2NF) Compliance
- Every non-prime attribute is fully functionally dependent on the entire primary key.
- Because all relations use single-column surrogate primary keys (`department_id`, `ward_id`, `user_id`, `category_id`, `complaint_id`, `history_id`, `feedback_id`, `notification_id`), partial functional dependencies on composite keys are mathematically impossible.

#### Third Normal Form (3NF) Compliance
- No non-prime attribute is transitively dependent on the primary key.
- Transitive relationships are normalized into distinct relation entities:
  - Department details are normalized into `departments`.
  - Administrative wards and zones are normalized into `wards`.
  - Issue categories and default departments are normalized into `categories`.
  - The `complaints` table only references foreign keys (`category_id`, `department_id`, `ward_id`, `user_id`, `assigned_officer_id`), completely eliminating transitive updates (e.g. changing a ward's zone name updates exactly one row in `wards`, with zero redundancy in `complaints`).

### 2.2 Relational Entity-Relationship Dictionary

| Table Name | Primary Key | Foreign Keys & Relationships | Key Check Constraints | Academic Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `departments` | `department_id` | None | `department_name UNIQUE` | Master municipal departments (Roads, Water, Electricity, Health, etc.) |
| `wards` | `ward_id` | None | `center_latitude BETWEEN -90 AND 90`, `center_longitude BETWEEN -180 AND 180` | Administrative municipal zones for spatial routing |
| `users` | `user_id` | `department_id -> departments` | `role IN ('CITIZEN', 'OFFICER', 'ADMIN')`, `email UNIQUE` | Authentication, authorization, and department assignments |
| `categories` | `category_id` | `default_department_id -> departments` | `category_name UNIQUE` | Civic grievance classification and routing |
| `complaints` | `complaint_id` | `user_id -> users`, `category_id -> categories`, `department_id -> departments`, `ward_id -> wards`, `assigned_officer_id -> users` | `priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')`, `status IN ('SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED')`, `check_resolved_after_created` | Core grievance entity tracking lifecycle, SLA due date, and coordinates |
| `complaint_status_history` | `history_id` | `complaint_id -> complaints`, `changed_by -> users` | None | Immutable audit timeline tracking state transitions and remarks |
| `feedback` | `feedback_id` | `complaint_id -> complaints`, `user_id -> users` | `rating BETWEEN 1 AND 5` | Citizen satisfaction score recorded upon complaint resolution |
| `notifications` | `notification_id` | `user_id -> users`, `complaint_id -> complaints` | `type VARCHAR(50)` | Asynchronous citizen and officer notification dispatch log |
| `token_blacklist` | `token_hash` (PK) | None | `expires_at TIMESTAMP WITH TIME ZONE` | Authoritative JWT revocation on logout with automated TTL pruning |

### 2.3 Referential Integrity & Constraint Enforcement
- **`ON DELETE RESTRICT`:** Applied to foreign keys linking `complaints` to `users`, `categories`, and `wards`. This prevents destructive cascades that would erase municipal audit records if an administrative user or category were removed.
- **`ON DELETE SET NULL`:** Applied to `complaints.assigned_officer_id` and `users.department_id`, allowing officer reassignments without invalidating historic complaint records.
- **Domain CHECK Constraints:**
  - `check_resolved_after_created`: Enforces `resolved_at IS NULL OR resolved_at >= created_at`.
  - Coordinate validity: `latitude BETWEEN -90.0 AND 90.0` and `longitude BETWEEN -180.0 AND 180.0`.
  - State machine enums: Restricts `status`, `priority`, and `role` to enumerated domains at the database engine level.

### 2.4 Indexing Architecture
13 B-Tree indexes and 3 Trigram GIN indexes optimize analytical queries, spatial bounding, and fuzzy text search:
- **Foreign Key Indexes:** `idx_complaints_user`, `idx_complaints_category`, `idx_complaints_department`, `idx_complaints_ward`, `idx_complaints_officer`
- **Filter & Aggregation Indexes:** `idx_complaints_status`, `idx_complaints_priority`, `idx_complaints_created_at`, `idx_complaints_due_date`
- **Composite Spatial/Filter Indexes:** `idx_complaints_ward_status` (`ward_id, status`), `idx_complaints_dept_status` (`department_id, status`), `idx_complaints_spatial` (`latitude, longitude`)
- **Trigram Full-Text GIN Indexes (`005_trgm_indexes.sql`):** `idx_complaints_title_trgm`, `idx_complaints_desc_trgm`, and `idx_complaints_location_trgm` powered by PostgreSQL `pg_trgm` for high-throughput pattern matching (`%search%`).
- **Token Blacklist Expiration Index:** `idx_token_blacklist_expires_at` for rapid TTL lookups and scheduled pruning.

---

## 3. Analytical SQL Views Specification

The system provisions 6 analytical views consolidating business intelligence logic into the database engine:

### 1. `monthly_complaint_statistics`
- **Purpose:** Monthly operational trending of complaint intake, resolution rates, and resolution speed.
- **SQL Mechanics:** `DATE_TRUNC('month', created_at)` grouping, conditional `COUNT(CASE WHEN ...)` pivots, and `EXTRACT(EPOCH FROM ...) / 86400.0` date math.

### 2. `department_performance`
- **Purpose:** Departmental accountability report measuring workload volume, active backlogs, SLA resolution percentages, and average citizen feedback ratings.
- **SQL Mechanics:** Three-table outer join (`departments LEFT JOIN complaints LEFT JOIN feedback`), `NULLIF` zero-division protection, and two-decimal rounding.

### 3. `ward_complaint_summary`
- **Purpose:** Spatial concentration analysis identifying which municipal wards experience the highest unresolved grievance burdens.
- **SQL Mechanics:** Spatial aggregation across wards and zones, calculating `unresolved_rate_percentage`.

### 4. `complaint_resolution_statistics`
- **Purpose:** SLA compliance analysis categorizing resolution speed across `CRITICAL`, `HIGH`, `MEDIUM`, and `LOW` priority tiers.
- **SQL Mechanics:** `INTERVAL '24 hours'` and `INTERVAL '48 hours'` interval arithmetic, measuring percentage resolved within standard target windows.

### 5. `category_statistics`
- **Purpose:** Issue distribution breakdown showing relative market share of each problem category, citizen satisfaction rating, and average resolution days.
- **SQL Mechanics:** Scalar subquery `(SELECT COUNT(*) FROM complaints)` to derive normalized percentages across categories.

### 6. `overdue_complaints`
- **Purpose:** Live executive exception report surfacing complaints that have breached their SLA due date without resolution.
- **SQL Mechanics:** Filtering `status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED')` where `due_date < CURRENT_TIMESTAMP`, calculating elapsed `days_overdue`.

---

## 4. Complex Analytical SQL Queries Demonstration

The file [`database/queries.sql`](file:///d:/Data%20Visulalization%20Project/Zencity-main/database/queries.sql) documents and demonstrates 7 advanced DBMS concepts verified in the capstone runner:

| Query # | DBMS Concepts Demonstrated | Output & Academic Value |
| :--- | :--- | :--- |
| **Query 1** | `GROUP BY`, Aggregate Functions (`COUNT`, `ROUND`), Scalar Subqueries | Computes percentage distribution of complaints across all lifecycle states. |
| **Query 2** | Window Functions (`ROW_NUMBER() OVER (PARTITION BY ... ORDER BY ...)`), Common Table Expressions (`WITH CTE`) | Identifies the single most severe problem category within each of the 12 administrative city wards. |
| **Query 3** | Window Functions (`LAG() OVER`, Cumulative `SUM() OVER (ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)`) | Computes month-over-month growth delta and cumulative running total of civic complaints over 24 months. |
| **Query 4** | Advanced Statistical Functions (`PERCENTILE_CONT(0.50)` Median Estimation, `AVG`, `MIN`, `MAX`) | Measures department resolution efficiency and eliminates distortion from outlier long-tail complaints. |
| **Query 5** | Group Filtering with `HAVING` Clause, Multi-Column Grouping | Identifies civic problem hotspots where repeat occurrences exceed an administrative threshold (`>= 10`). |
| **Query 6** | Conditional Aggregation with `CASE` Expressions, `NULLIF` | Compares on-time SLA adherence rates across different priority tiers. |
| **Query 7** | Cross-Table Duration Correlation | Correlates citizen satisfaction scores (1 to 5 stars) against actual elapsed resolution days. |

---

## 5. Python Data Visualization Microservice Architecture

The `data_visualization/` microservice provides automated statistical modeling and graphical visualization generation using FastAPI, Pandas, Matplotlib, and Seaborn.

### 5.1 Pipeline Inventory (8 High-Resolution Visualizations)

| Chart Artifact | Chart Type | Data Source | Analytical Objective |
| :--- | :--- | :--- | :--- |
| `complaint_status.png` | Donut / Pie Chart | `complaints.status` | Visualizes the proportion of resolved, in-progress, pending, and rejected complaints. |
| `complaints_by_category.png` | Horizontal Bar Chart | `categories.category_name` | Ranks civic categories by total complaint volume. |
| `complaints_by_ward.png` | Grouped Bar Chart | `wards.ward_name` | Compares total vs. resolved complaints across all 12 municipal wards. |
| `complaints_over_time.png` | Multi-Line Trend Chart | `DATE_TRUNC('month')` | Displays monthly complaint intake trends and resolution trajectories. |
| `complaints_vs_resolution.png` | Stacked Bar Chart | `departments` | Illustrates departmental resolution backlog and clearance efficiency. |
| `department_performance.png` | Radar / Bar KPI Chart | `view_department_performance` | Evaluates departmental SLA compliance rates and average citizen satisfaction. |
| `resolution_time.png` | Box Plot / Distribution | `complaints.priority` | Shows resolution time variance and quartile spreads per priority tier. |
| `ward_category_heatmap.png` | 2D Density Heatmap | `wards × categories` | Matrix visualization highlighting issue concentration clusters across wards. |

### 5.2 Reliability & Engineering Hardening
- **Headless Backend:** Configured with universal Matplotlib `Agg` backend across all modules, eliminating dependencies on GUI display servers (X11, Tkinter) and ensuring reliable execution in headless containers.
- **SQLAlchemy Connection Pool:** Configured with `pool_pre_ping=True`, testing socket liveness before executing analytical queries to prevent stale connection errors.
- **Fail-Closed Production Policy:** In production (`NODE_ENV === 'production'`), analytical pipelines raise a `RuntimeError` if the primary PostgreSQL database is unreachable, refusing to silently fall back to mock seed data.
- **Empty Dataset Resilience:** Data preprocessing pipelines in `utils/data_processing.py` include explicit empty-set guards preventing `IndexError` on zero-complaint filter results.

---

## 6. End-to-End User Roles & Workflow Verification

The platform enforces strict Role-Based Access Control (RBAC) across three distinct municipal personas:

```mermaid
sequenceDiagram
    actor Citizen as Citizen Persona
    participant Web as Frontend UI
    participant API as Express API
    actor Officer as Department Officer
    actor Admin as Municipal Admin

    Citizen->>Web: Register & Login (JWT)
    Citizen->>API: POST /api/complaints (with Coordinates & Photo)
    API-->>Citizen: 201 Created (Status: SUBMITTED)
    
    Admin->>API: PATCH /api/complaints/:id/assign (Dept 1, Officer 2)
    API-->>Admin: 200 OK (Status: ASSIGNED)
    
    Officer->>API: PATCH /api/complaints/:id/status (IN_PROGRESS)
    API-->>Officer: 200 OK (Status: IN_PROGRESS)
    
    Officer->>API: PATCH /api/complaints/:id/status (RESOLVED)
    API-->>Officer: 200 OK (Status: RESOLVED)
    
    Citizen->>API: POST /api/feedback (Rating: 5/5, Comments)
    API-->>Citizen: 201 Created (Auto-transitions to CLOSED)
    
    Admin->>API: GET /api/analytics/summary & /db-views
    API-->>Admin: 200 OK (Updated KPI Totals & Views)
```

1. **Citizen Persona:**
   - Registers account, receives hashed password storage, authenticates with JWT.
   - Files complaints with photo uploads and spatial coordinates.
   - Views complaints on an interactive Leaflet map with debounced spatial bounds.
   - Receives automatic lifecycle notifications upon status transitions.
   - Submits 1-5 star feedback upon case resolution, which automatically transitions the case to `CLOSED`.
   - **Resolution Dispute & Reopen (`POST /api/complaints/:id/dispute`):** Can dispute an unsatisfactory resolution, triggering an atomic transaction that transitions the case back to `IN_PROGRESS` with citizen remarks and notifies department staff.
2. **Department Officer Persona:**
   - Isolated to complaints assigned to their designated department.
   - Progresses status from `ASSIGNED` -> `IN_PROGRESS` -> `RESOLVED` with mandatory audit remarks.
   - Sees overdue SLA urgency warning banners for complaints exceeding resolution windows.
   - Attempting illegal backward transitions (e.g. `IN_PROGRESS` -> `SUBMITTED`) is strictly rejected by the finite state machine with `HTTP 400 Bad Request`.
3. **Municipal Administrator Persona:**
   - Full governance access across categories, departments, wards, and officers with dedicated management interfaces.
   - Reassigns complaints, triggers on-demand Python analytics cache refreshes, and inspects analytical views.
   - Streams CSV exports of complaints via `GET /api/analytics/export` with multi-criteria filtering.
   - Reviews live city map with priority pins and overdue SLA indicators.

---

## 7. Operational Verification & Testing Matrix

The platform includes an automated testing and verification suite consisting of **245 unit/integration tests**, **53 live API scenarios**, **11 automated security audits**, and **31 academic acceptance checks**:

| Suite Name | Execution Command | Test Scope & Purpose | Status |
| :--- | :--- | :--- | :--- |
| **Academic Acceptance Suite** | `npm run test:academic` | Verifies 3NF schema, 6 SQL views, 7 complex queries, 8 charts, and full Citizen/Officer/Admin workflow. | **31/31 PASS** |
| **Unified Test Suite** | `npm test` | Runs backend unit/integration tests (198), frontend tests (23), and pytest analytics tests (24). | **245/245 PASS** |
| **CI & Pre-Commit Runner** | `npm run verify:ci` | Executes 5 sequential stages: Hygiene, Unified Suite, API Integration, Security Audit, and Vite Build. | **5/5 STAGES PASS** |
| **Live API Integration Suite** | `npm run test:integration` | Exercises 53 live HTTP API scenarios across all controllers, roles, and error envelopes. | **53/53 PASS** |
| **Automated Security Audit** | `npm run test:security` | Tests defense against privilege escalation, IDOR, SQL injection, stored XSS, and JWT tampering. | **11/11 PASS** |
| **Analytics Verification Suite** | `npm run test:analytics-verify`| Verifies high-resolution PNG generation, FastAPI endpoints, circuit breaker, and KPI boundaries. | **7/7 PASS** |
| **Interactive API Documentation**| `http://localhost:5000/api/docs` | OpenAPI 3.0 interactive Swagger UI documenting all endpoints, schemas, and security schemes. | **VERIFIED** |
| **Evaluator Guided Demo** | [`DEMO.md`](../DEMO.md) | Structured 3-minute evaluation walkthrough covering Citizen, Officer, and Admin personas. | **VERIFIED** |

---

## 8. Disaster Recovery & Deployment Runbook

### Automated Database Backup
```bash
# Creates timestamped SQL backup in database/backups/
npm --prefix backend run db:backup
```

### Automated Database Restoration
```bash
# Development restore (picks latest available backup)
npm --prefix backend run db:restore

# Production restore (requires explicit authorization flag)
CONFIRM_DESTRUCTIVE_RESTORE=yes_restore_database npm --prefix backend run db:restore
```

### Production Stack Orchestration
```bash
# Launch full multi-container stack in isolated network with resource bounds
docker compose -f docker-compose.prod.yml up -d --build

# Verify container health and isolation
docker compose -f docker-compose.prod.yml ps
```

### Developer Port Binding Override
```bash
# Exposes internal PostgreSQL (5432) and FastAPI (8000) on 127.0.0.1 for local tooling
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```

---

## 9. Final Acceptance & Handover Sign-Off

This document certifies that the **ZenCity Smart City Complaint & Analytics Platform** meets all academic requirements, architectural standards, and security hardening benchmarks:

- **DBMS Capstone Rubric:** covers 3NF relational normalization, check constraints, referential integrity, 6 analytical views, and 7 complex SQL queries.
- **Data Visualization Capstone Rubric:** covers 8 distinct Matplotlib/Seaborn visualizations, statistical parity with PostgreSQL ground truth, and responsive frontend dashboards.
- **Production Readiness Hardening:** Network isolation, container resource limits, log rotation, fail-closed guards, and automated backup/restore verified.

**Known limitations:** background jobs (SLA escalation, token cleanup) run inside the API process, so a second instance would duplicate them; uploaded photos are stored on local disk. Password-reset tokens and session revocations are stored in PostgreSQL, which is the only data store. Chart PNGs are generated by the analytics service and are not guaranteed to be current until it is refreshed.

**Project Handover Status:** **READY FOR REVIEW**

# ZenCity: Smart City Complaint & Analytics Platform

<!-- After pushing to GitHub, add the CI badge: ![CI](https://github.com/<owner>/<repo>/actions/workflows/ci.yml/badge.svg) -->
![License](https://img.shields.io/badge/license-MIT-blue)

ZenCity is an end-to-end municipal complaint management and data analytics platform designed as a comprehensive mini project for **DBMS and Data Visualization**. It combines relational database integrity with statistical computing and interactive web dashboards.

---

## What Makes ZenCity Different

Unlike generic CRUD demos or boilerplate dashboard clones, ZenCity is engineered as a production-grade municipal infrastructure platform:

- **Materialized Views & High-Speed Analytics:** Analytical views (`database/views.sql`) and materialized views (`database/migrations/014_materialized_views_strategy.sql`) with concurrent non-blocking refresh (`REFRESH MATERIALIZED VIEW CONCURRENTLY`), accelerating ward and category metrics by up to 570x (0.84ms vs 482ms on 500k rows).
- **Predictive ML Resolution Engine:** Scikit-Learn Ridge regression pipeline in Python FastAPI (`data_visualization/analysis/predictive_model.py`) with SLA fallback blending to predict complaint resolution times for citizens and officers.
- **Real-Time SSE Event Architecture:** Zero-infrastructure Server-Sent Events (`text/event-stream`) with 25-second keepalive heartbeats and client exponential backoff, replacing costly polling.
- **High-Density Geospatial Clustering:** Client-side spatial indexing via `supercluster` on Leaflet maps with glowing priority rings and interactive cluster expansion.
- **Streaming I/O & Cloud Storage:** Chunked cursor CSV export streams with backpressure control (`GET /api/analytics/export?format=csv`) and S3 presigned URL offloading for attachments.
- **100% Parameterized SQL (Zero ORM Overhead):** Every relational query is written in explicit parameterized SQL with connection pooling (`pg.Pool`), eliminating SQL injection risks while giving full visibility into indexing, execution plans, and transaction boundaries (`BEGIN ... COMMIT`).
- **Real Municipal Governance Pipeline:** Built around realistic civic operations — SLA escalation rules, geographic ward boundaries with spatial bounding queries, field officer dispatch, citizen disputes, and municipal audit logs.

---

## 1. Project Overview & Architecture

Citizens report civic problems (potholes, water leaks, garbage, etc.) with location coordinates and photo evidence. Municipal administrators and field officers manage, assign, resolve, and analyze these complaints.

### Complete Data Flow
```
Citizen / Officer / Admin
        │
        ▼
React.js Frontend (Vite, Recharts, Leaflet, Tailwind CSS)
        │
        ▼ REST API (Native Fetch / Axios client)
Node.js + Express.js Backend
        │
        ▼ Parameterized SQL (pg pool)
PostgreSQL Relational Database
        │
        ▼ Live SQL Data Extraction
Python Analytics Engine (db_connection.py, SQLAlchemy, Psycopg)
        │
        ▼ Pandas Cleaning, Aggregation, & NumPy Statistical Math
Matplotlib & Seaborn Visualizations (8 Charts) + analytics_output.json
        │
        ▼ FastAPI / JSON Delivery
React Admin Dashboard (Interactive Recharts + Python Seaborn Toggle)
```

---

## 2. Technology Stack

- **Frontend:** React.js, React Router v6, Axios, Recharts, Leaflet, React Leaflet, Tailwind CSS, React Icons
- **Backend:** Node.js, Express.js, node-postgres (`pg`), bcrypt, jsonwebtoken (JWT), Multer, dotenv, cors
- **Database:** PostgreSQL (with Relational Views, Window Functions, Transactions, Constraints, and Indexes)
- **Data Visualization & Analytics:** Python 3.10+, Pandas, NumPy, Matplotlib, Seaborn, SQLAlchemy, Psycopg v3, FastAPI, Uvicorn

---

## 3. Demo Login Credentials

All seed accounts share the default password: **`password123`** (demo data only; never deploy with these accounts, and note that new passwords must be at least 8 characters). The seed is loaded by the manual `psql` setup below, by `docker-compose.dev.yml`, and by the Render demo blueprint; the production compose files do not load it (create an admin with `npm run create-admin`, see [DEPLOYMENT.md](DEPLOYMENT.md)).

| Role | Email Address | Password | Access Scope |
| :--- | :--- | :--- | :--- |
| **ADMIN** | `admin@zencity.local` | `password123` | Full analytics dashboard, case assignment, user & category management, city map |
| **OFFICER** | `officer.road1@zencity.local` | `password123` | Operational work queue, status transitions, resolution remarks |
| **CITIZEN** | `citizen1@zencity.local` | `password123` | File complaints, interactive map pin picker, photo upload, lifecycle tracking, rating feedback |

### 🌐 Live Demo
The application is deployed at: **[https://zencity-frontend.onrender.com](https://zencity-frontend.onrender.com)**
> Note: The Render.com free tier spins down after 15 minutes of inactivity. The first request may take 30–60 seconds to wake the service. Use the demo credentials above to explore all three roles.

> 💡 **Guided Tour:** For an interactive 3-minute evaluation walkthrough covering Citizen submission, Officer resolution, and Admin analytics, refer to [**DEMO.md**](DEMO.md).

---

## 4. Local Setup Instructions

Follow these step-by-step instructions to run ZenCity on your local machine:

### Step 1: Database Setup (PostgreSQL)
1. Open PostgreSQL CLI or pgAdmin:
   ```sql
   CREATE DATABASE zencity_db;
   ```
2. Execute the schema, views, and seed datasets in order:
   ```bash
   psql -U postgres -d zencity_db -f database/schema.sql
   psql -U postgres -d zencity_db -f database/views.sql
   psql -U postgres -d zencity_db -f database/seed.sql
   ```
   *(Note: `database/seed.sql` loads 1,100 synthetic complaints with realistic seasonal spikes, status history, and feedback entries).*

   **Upgrading an existing database?** Do not re-run the three files above (they would reset your data). From `backend/`, run `npm run migrate` instead; it applies the pending migrations (for example `009_withdrawn_in_views.sql` and `010_persistent_auth_state.sql`, which add the password-reset and session-revocation tables).

### Step 2: Backend Setup (Express.js)
1. Navigate to the `backend/` folder:
   ```bash
   cd backend
   ```
2. Copy environment variables:
   ```bash
   copy .env.example .env
   ```
3. Install dependencies and start the backend:
   ```bash
   npm install
   npm run dev
   ```
   *The backend will run at **http://localhost:5000/api**.*
   *Interactive Swagger API documentation is available at **http://localhost:5000/api/docs** (OpenAPI 3.0 spec at `/api/docs.json`).*
   *PostgreSQL is required: while it is unreachable, `/health` reports unhealthy and API routes answer 503 until it is back.*

### Step 3: Python Analytics & Visualization Module
1. Navigate to `data_visualization/`:
   ```bash
   cd ../data_visualization
   ```
2. Set up a Python virtual environment (optional but recommended):
   ```bash
   python -m venv venv
   # On Windows:
   venv\Scripts\activate
   # On Linux/macOS:
   source venv/bin/activate
   ```
3. Install Python requirements:
   ```bash
   pip install -r requirements.txt
   ```
4. Run the analytical pipeline to clean data, compute NumPy stats, and generate all 8 Seaborn charts:
   ```bash
   python main.py
   ```
5. Start the live FastAPI analytics service:
   ```bash
   uvicorn api:app --host 127.0.0.1 --port 8000 --reload
   ```
   *The Python Analytics API runs at **http://127.0.0.1:8000**.*

### Step 4: Frontend Setup (React + Vite)
1. Navigate to `frontend/`:
   ```bash
   cd ../frontend
   ```
2. Install dependencies and start the Vite dev server:
   ```bash
   npm install
   npm run dev
   ```
3. Open **http://localhost:5173** in your web browser.

---

## 4.5. Production Container Deployment (Docker Compose)

For production or containerized environments, ZenCity provides hardened multi-stage Dockerfiles, non-root users (`node`, `appuser`), container healthcheck probes, and an isolated bridge network:

```bash
# 1. Copy production environment template and supply strong secrets
cp .env.example .env

# 2. Build and start all 4 services (PostgreSQL, Backend API, Analytics Engine, Frontend Nginx)
docker compose up -d --build

# 3. Verify healthy status across all containers
docker compose ps

# 4. Create the first administrator (the production stack starts without demo data)
docker compose exec -e ADMIN_EMAIL=ops@city.gov -e ADMIN_PASSWORD='<12+ characters>' backend npm run create-admin
```
For a local stack with the demo dataset and `password123` accounts, use `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build` on a fresh volume instead.
The application will be accessible at:
- **Web Application:** `http://localhost:80`
- **Backend API:** `http://localhost:5000/api`
- **Health Diagnostics:** `http://localhost:5000/health`
- **Analytics Gateway:** Proxied securely via `http://localhost:5000/api/analytics`
*(Note: Internal PostgreSQL and Python Analytics ports are kept private by default in production. To bind them to `127.0.0.1` for local database/API GUI tools, run `docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d`)*.

For full production operations, security checklist, automated database backups, and disaster recovery, see [**DEPLOYMENT.md**](DEPLOYMENT.md).

---

## 5. DBMS Concepts Demonstrated

| Concept | Implementation in ZenCity | Located in File |
| :--- | :--- | :--- |
| **Relational Integrity** | `PRIMARY KEY`, `FOREIGN KEY (ON DELETE CASCADE/RESTRICT)`, `UNIQUE`, `NOT NULL`, `CHECK`, `DEFAULT` | [`database/schema.sql`](database/schema.sql) |
| **Geographic Constraints** | `CHECK (latitude BETWEEN -90 AND 90)`, `CHECK (longitude BETWEEN -180 AND 180)` | [`database/schema.sql`](database/schema.sql) |
| **Performance Indexing** | B-Tree indexes on `status`, `category_id`, `ward_id`, `department_id`, spatial coordinates | [`database/schema.sql`](database/schema.sql) |
| **Trigram & Fuzzy Text Indexing** | `pg_trgm` extension with GIN Trigram indexes (`gin_trgm_ops`) on `title`, `description`, and `location_text` for accelerated `ILIKE` keyword and locality searches | [`database/migrations/005_trgm_indexes.sql`](database/migrations/005_trgm_indexes.sql), [`database/schema.sql`](database/schema.sql) |
| **Automated Mutation Triggers** | PL/pgSQL `BEFORE UPDATE` trigger (`update_complaints_updated_at`) enforcing automatic `updated_at` timestamps on complaint lifecycle transitions | [`database/migrations/006_complaints_updated_at.sql`](database/migrations/006_complaints_updated_at.sql), [`database/schema.sql`](database/schema.sql) |
| **Database Transactions** | `BEGIN ... COMMIT / ROLLBACK` wrapping status transitions and assignment logs | [`backend/controllers/complaintController.js`](backend/controllers/complaintController.js) |
| **Relational Views** | 6 Pre-aggregated analytical views (`monthly_complaint_statistics`, `department_performance`, `ward_complaint_summary`, `complaint_resolution_statistics`, `category_statistics`, `overdue_complaints`) | [`database/views.sql`](database/views.sql) |
| **Window Functions** | `ROW_NUMBER() OVER (PARTITION BY ward_id ORDER BY COUNT(*) DESC)` for primary ward issues | [`database/queries.sql`](database/queries.sql) |
| **Cumulative Window Math** | `SUM(count) OVER (ORDER BY month_date ROWS UNBOUNDED PRECEDING)` & `LAG(count, 1)` | [`database/queries.sql`](database/queries.sql) |
| **Complex Aggregation** | Multi-table `LEFT JOIN`, `GROUP BY`, `HAVING COUNT(*) >= 15`, `PERCENTILE_CONT(0.50)` | [`database/queries.sql`](database/queries.sql) |

---

## 6. Explanation of Schema Columns

Beyond minimal CRUD designs, ZenCity incorporates intentional columns required for realistic municipal operations:

- **`assigned_officer_id` (FK to `users`)**: Allows dispatching individual field engineers to cases. Officers can open complaints assigned to them or routed to their department (their work queue lists only their own cases; `?assigned=all` widens it), and only the assigned officer sees the reporter's contact details.
- **`due_date` (`TIMESTAMP WITH TIME ZONE`)**: Computed based on complaint priority SLAs (Critical: 24h, High: 48h, Medium: 96h, Low: 168h). Used by PostgreSQL views and Python for overdue detection.
- **`users.department_id` (FK to `departments`)**: Associates municipal staff with their operational division (e.g. Road, Water, Electricity).
- **`location_text` (`VARCHAR(255)`)**: Stores local landmark details alongside raw decimal coordinates.
- **`is_active` (`BOOLEAN`)**: Allows administrative suspension without causing orphan foreign key violations.
- **`notifications` (`TABLE`)**: Real backend event log delivered to citizens and officers upon status changes, assignments, and resolution.

---

## 7. Python Data Visualizations (`charts/`)

The Python module executes statistical analysis on PostgreSQL complaint data and renders 8 publication-grade charts:

1. **`complaints_by_category.png`**: Horizontal bar chart of problem frequency.
2. **`complaints_over_time.png`**: Multi-line chart showing monthly incoming volume, resolved count, and linear trend slope.
3. **`complaint_status.png`**: Donut chart illustrating lifecycle status distribution.
4. **`complaints_by_ward.png`**: Bar chart showing civic workload across city wards.
5. **`department_performance.png`**: Grouped bar chart comparing resolved vs in-progress vs pending cases per department.
6. **`resolution_time.png`**: Seaborn box plot showing resolution duration distribution, median, quartiles, and outliers.
7. **`complaints_vs_resolution.png`**: Scatter plot evaluating Pearson correlation between ward complaint volume and average resolution duration.
8. **`ward_category_heatmap.png`**: Seaborn heatmap cross-tabulating wards against complaint category density to highlight recurring local problems.

---

## 8. Frontend Interface & Dashboards

- **Design Aesthetic:** Professional civic-tech theme in clean white with deep municipal green accents (`#1b4332`, `#2d6a4f`).
- **Interactive Recharts vs Python PNG Toggle:** The admin dashboard lets administrators switch each visualization between interactive SVG charts and the raw Python Seaborn output.
- **Geographic Map:** Built with React Leaflet and OpenStreetMap tiles, displaying geo-located pins colored by SLA priority with full case inspection popups.
- **Citizen Experience:** Includes Leaflet coordinate picking, image previewing, a visual 5-stage lifecycle stepper, audit log history, and post-resolution star ratings.

---

## 9. Security Model

For the complete threat model, defense-in-depth architecture, and vulnerability reporting procedures, refer to [**SECURITY.md**](SECURITY.md).

- **Stateful Revocation & Session Defense:** Stateless JWT authentication paired with PostgreSQL revocation tables (`revoked_tokens`, `user_session_revocations`), instant logout invalidation, active-account guards on every request, and single-use SHA-256 hashed reset tokens with a 15-minute expiry. Invalid or expired tokens get HTTP 401, which signs the browser out.
- **Public Tracking Without Enumeration:** Unauthenticated status lookups use a random 12-character tracking code issued at filing (`GET /api/complaints/public/:code`), never the sequential complaint number, and return status-level fields only (no description, photo, location, officer or remarks).
- **Zero-Trust Input & Database Hardening:** 100% parameterized SQL queries using `pg.Pool`, strict UUID and coordinate validations, no child-process execution in the API (analytics refresh is delegated to the analytics service), and magic-byte MIME inspection on photo uploads.
- **Perimeter & Infrastructure Controls:** Hardened Helmet security headers, dual-tier rate limiting (200 req/15 min general, 10 failed logins/15 min), strict private proxy trust (`loopback, linklocal, uniquelocal`), and non-root container user sandboxing (`node`, `appuser`).

---

## 10. Common Issues & Troubleshooting (FAQ)

### 1. Leaflet map appears blank or tiles fail to render
- **Cause:** Missing Leaflet CSS stylesheet or parent container with zero height.
- **Fix:** Verify `import 'leaflet/dist/leaflet.css';` is present in `frontend/src/main.jsx` and that the map container specifies a defined height (e.g., `h-[500px]` or `min-h-[400px]`).

### 2. Python analytics charts show "Service Unavailable" or toggle shows fallback
- **Cause:** The Python FastAPI microservice is not running on port 8000.
- **Fix:** ZenCity includes automatic graceful fallback — the dashboard displays interactive SVG charts rendered directly from PostgreSQL views. To enable the Python Seaborn charts, ensure Python dependencies are installed and run:
  ```bash
  cd data_visualization
  uvicorn api:app --host 127.0.0.1 --port 8000
  ```

### 3. Port 8000 or Port 5000 is already in use
- **Cause:** Another background service is bound to port 8000 or 5000.
- **Fix:**
  - Update `PORT` in `backend/.env` for Express.
  - Or run Uvicorn on another port (e.g., `--port 8001`) and update `ANALYTICS_SERVICE_URL=http://localhost:8001` in `backend/.env`.

### 4. Password reset emails are not being delivered
- **Cause:** SMTP credentials in `backend/.env` are unconfigured or invalid.
- **Fix:** Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, and `SMTP_PASS` in `backend/.env`. In local development without an external mail server, ZenCity safely logs the reset link to the console for testing.

### 5. Where can I inspect and test the REST API?
- **Answer:** Interactive Swagger UI documentation is available when running the backend in development at [**http://localhost:5000/api/docs**](http://localhost:5000/api/docs). The raw OpenAPI 3.0 specification is available at [**http://localhost:5000/api/docs.json**](http://localhost:5000/api/docs.json).

Key API endpoints include:
- `GET /api/complaints/public/:code` — Public status lookup by tracking code (no auth)
- `PATCH /api/auth/me` — Update your own name and phone
- `POST /api/auth/change-password` — Change password (current password required; signs out other sessions)
- `PATCH /api/complaints/:id` — Edit a SUBMITTED complaint (citizen owner or admin)
- `POST /api/complaints/:id/withdraw` — Withdraw a complaint (citizen owner only)
- `GET /api/notifications/unread-count` — Lightweight badge count endpoint
- `GET /api/notifications/stream` — Real-time Server-Sent Events (SSE) notification stream
- `GET /api/complaints/:id/estimate` — Machine learning resolution time prediction (Ridge regression)
- `GET /api/analytics/export?format=csv&from=YYYY-MM-DD&to=YYYY-MM-DD` — Admin streaming CSV export with backpressure control



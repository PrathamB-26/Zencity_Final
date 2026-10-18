# ZenCity — Production Deployment & Operations Runbook

This document provides the standard operating procedures, architectural topology, configuration guides, and disaster recovery protocols for deploying and maintaining the **ZenCity Smart City Complaint & Analytics Platform** in production environments.

---

## 1. Architectural Topology

ZenCity is structured as a resilient, multi-tier micro-monolith running inside isolated container networks:

```
                          Internet / Clients
                                  │
                                  ▼ (HTTP 80 / HTTPS 443)
                    ┌───────────────────────────┐
                    │  Nginx Web Proxy (Alpine)  │
                    │  - Static Asset Delivery  │
                    │  - Gzip & Cache-Control   │
                    │  - Security Headers       │
                    │  - X-Request-Id Forward   │
                    └─────────────┬─────────────┘
                                  │
        ┌─────────────────────────┴─────────────────────────┐
        │ /                                                 │ /api/ & /uploads/
        ▼                                                   ▼
┌──────────────────┐                               ┌──────────────────────────┐
│ React 18 SPA     │                               │ Node.js 20 Express API   │
│ Built with Vite  │                               │ - Non-Root 'node' User   │
│ Code-Split Chunks│                               │ - JWT Auth & RBAC        │
└──────────────────┘                               │ - Parameterized SQL Pool │
                                                   │ - Rate Limiting & Helmet │
                                                   └───────────┬──────────────┘
                                                               │
                     ┌─────────────────────────────────────────┼────────────────────────────────────────┐
                     │ Parameterized SQL                       │ Internal HTTP + X-Internal-Token       │ Resilient In-Memory Fallback
                     ▼                                         ▼                                        ▼
┌──────────────────────────────────────────┐    ┌───────────────────────────────────┐    ┌────────────────────────────────────────┐
│ PostgreSQL 16 (Relational Store)         │    │ Python 3.11 FastAPI Analytics     │    │ Seed Engine & Statistical Cache        │
│ - Non-Destructive Migrations             │    │ - Non-Root 'appuser' User         │    │ - 5-Second Circuit Breaker             │
│ - Composite Covering Indexes             │    │ - Pandas / NumPy Statistical Math │    │ - Zero-Downtime Cold Start Fallback    │
│ - Analytical Views & Integrity Triggers  │    │ - Matplotlib & Seaborn Charts     │    │ - Sub-15ms Cached Reads                │
└──────────────────────────────────────────┘    └───────────────────────────────────┘    └────────────────────────────────────────┘
```

---

## 2. Production Prerequisites & Resource Requirements

| Component | Minimum Spec | Recommended Production Spec | Scaling Strategy |
| :--- | :--- | :--- | :--- |
| **CPU** | 2 vCPUs | 4 vCPUs | Horizontal container replicas behind reverse proxy |
| **Memory (RAM)** | 2 GB | 4 GB - 8 GB | Adjust Node `--max-old-space-size` and PostgreSQL `shared_buffers` |
| **Storage** | 20 GB SSD | 50+ GB NVMe SSD | Dedicated volume mount for `/var/lib/postgresql/data` |
| **Container Engine**| Docker 24.0+ | Docker Engine 25+ or Kubernetes 1.28+ | Multi-stage scratch/alpine images |
| **Compose Engine** | Docker Compose v2.20+ | Docker Compose v2.26+ | Declarative healthcheck-gated startup |

---

## 3. Environment & Secrets Configuration

All configuration is managed through environment variables. **Never commit production `.env` files to version control.**

### Key Environment Variables

| Variable | Description | Security Requirement | Example |
| :--- | :--- | :--- | :--- |
| `NODE_ENV` | Runtime environment mode | Set to `production` | `production` |
| `PORT` | Node.js listening port | Integer between 1 and 65535 | `5000` |
| `DB_HOST` | PostgreSQL host | Container service name or RDS endpoint | `postgres` |
| `DB_PORT` | PostgreSQL port | Port number | `5432` |
| `DB_NAME` | Relational database name | Database identifier | `zencity_db` |
| `DB_USER` | Relational database user | Dedicated application user | `postgres` |
| `DB_PASSWORD` | PostgreSQL password | High-entropy string | `Vault_Generated_Password_2026!` |
| `JWT_SECRET` | Secret key for JWT signing | **Min 32 characters, high entropy** | `d4f8a1c9e83b2764a51e89cf2039ab1e6720d...` |
| `JWT_EXPIRES_IN` | Token validity lifetime | Standard duration string | `7d` |
| `INTERNAL_SERVICE_KEY` | Shared inter-service key | **Min 16 characters, high entropy** | `a7c8e9b0d1f234567890abcdef123456` |
| `CLIENT_URL` | Allowed CORS origins | Comma-separated domain list | `https://zencity.example.com` |
| `PYTHON_API_URL` | Downstream analytics host | Internal container bridge URL | `http://analytics:8000` |
| `AUTH_CACHE_TTL_MS` | Per-instance cache for per-request auth lookups (default `30000`, `0` disables) | With several API instances, a deactivation, role change or logout made on one instance reaches the others within this time | `30000` |

> [!CAUTION]
> **Production Guard**: When `NODE_ENV=production`, ZenCity fails immediately during startup if `JWT_SECRET` is unset, default, or fewer than 32 characters, or if `INTERNAL_SERVICE_KEY` is fewer than 16 characters.

---

## 4. Single-Command Production Deployment

ZenCity includes hardened multi-stage Dockerfiles and an isolated `zencity-network` compose orchestrator.

### Step 1: Clone and Configure Secrets
```bash
git clone https://github.com/organization/zencity.git
cd zencity
cp .env.example .env
# Edit .env and supply production secrets (JWT_SECRET, DB_PASSWORD, INTERNAL_SERVICE_KEY)
```

### Step 2: Build and Launch Containers
```bash
docker compose pull --ignore-pull-failures
docker compose up -d --build
```

### Step 3: Verify Container Health Status
```bash
docker compose ps
```

### Step 4: Create the First Administrator
Production compose files (`docker-compose.yml`, `docker-compose.prod.yml`) load only the schema and views, **not** the demo dataset, because `database/seed.sql` contains well-known `password123` accounts. Create your own admin, then add departments, wards and categories from the admin console:
```bash
docker compose exec -e ADMIN_EMAIL=ops@city.gov -e ADMIN_NAME="City Operations" -e ADMIN_PASSWORD='<12+ characters>' backend npm run create-admin
```
Running it again for the same email promotes that account to ADMIN and resets its password.
Expected production output (PostgreSQL and Analytics internal to network; only Frontend and API Gateway exposed):
```
NAME                IMAGE                  STATUS                    PORTS
zencity-postgres    postgres:16-alpine     Up (healthy)              5432/tcp
zencity-backend     zencity-backend:latest Up (healthy)              0.0.0.0:5000->5000/tcp
zencity-analytics   zencity-analytics      Up (healthy)              8000/tcp
zencity-frontend    zencity-frontend       Up (healthy)              0.0.0.0:80->80/tcp
```

### Local Development / Debugging Port Access
To expose PostgreSQL (5432) or Python Analytics (8000) for local GUI tools (DBeaver, Postman) on your local machine, and to load the demo dataset, use the opt-in development override:
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```
> [!NOTE]
> `docker-compose.dev.yml` binds internal ports strictly to `127.0.0.1` (loopback only) to prevent accidental public network exposure, and mounts `database/seed.sql` so a fresh volume starts with the demo accounts. PostgreSQL only runs init scripts on an empty volume; run `docker compose down -v` first if the volume already exists.

### Safe Credential Rotation Checklist
If deploying this system to any staging or production environment, immediately rotate any credentials present in local `.env` files:
1. **PostgreSQL Credentials**: Generate a high-entropy password (e.g. `openssl rand -hex 24`) and set `POSTGRES_PASSWORD` and `DB_PASSWORD`.
2. **JWT Secret**: Generate a cryptographically secure token of at least 32 characters (e.g. `openssl rand -base64 48`) and set `JWT_SECRET`.
3. **Internal Service Key**: Generate a high-entropy inter-service shared secret of at least 16 characters (e.g. `openssl rand -hex 20`) and set `INTERNAL_SERVICE_KEY` identically in `backend/.env` and `data_visualization/.env`.
4. **Never commit `.env`**: Confirm `.gitignore` and `.dockerignore` prevent environment files from entering repository history or container build contexts.

### Outbound Email Provider & Password Reset Policy
In production (`NODE_ENV=production`), password reset endpoints refuse to simulate fake email dispatch. If no email provider is configured (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`), `POST /api/auth/forgot-password` fails closed with `HTTP 503 Service Unavailable`.
To enable production password reset:
1. Configure a production SMTP provider (SendGrid, Mailgun, AWS SES, or municipal mail gateway).
2. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM` in `backend/.env`.
3. In development mode without an email provider, reset tokens and links are logged to the secure backend console for debugging.
4. Reset tokens are single-use, hashed at rest (SHA-256), and valid for 15 minutes. Upon successful password reset, all previous user sessions are immediately invalidated.

---

## 5. Observability, Health Checks & Monitoring

ZenCity exposes rich health and diagnostic endpoints across all tiers without leaking sensitive passwords or tokens.

### Health Probes

| Endpoint | Protocol | Purpose | Expected Response |
| :--- | :--- | :--- | :--- |
| `GET /health` | HTTP | Container orchestrator liveness & readiness | `200 OK` (JSON diagnostics) |
| `GET /api/health` | HTTP | Public API gateway health probe | `200 OK` (JSON diagnostics) |
| `GET /nginx-health` | HTTP | Nginx reverse proxy health check | `200 OK` (`text/plain: healthy\n`) |
| `GET http://analytics:8000/health` | HTTP | Python analytics engine probe | `200 OK` (JSON diagnostics) |

### Sample Express Health Response
```json
{
  "status": "healthy",
  "timestamp": "2026-10-10T21:00:00.000Z",
  "uptime": 12480,
  "environment": "production",
  "service": "ZenCity Municipal Backend API",
  "version": "1.0.0",
  "node_version": "v20.18.0",
  "process": {
    "pid": 1,
    "memory_mb": {
      "rss": 48.32,
      "heap_used": 28.15,
      "heap_total": 35.40
    }
  },
  "database": "postgresql_connected",
  "database_engine": "PostgreSQL",
  "downstream": {
    "analytics_service_url": "http://analytics:8000",
    "circuit_breaker": "CLOSED",
    "cache_loaded": true
  }
}
```

### Request Correlation Tracing (`X-Request-Id`)
Every request passing through Nginx and Express is assigned a unique `X-Request-Id` UUID.
- If the incoming client or cloud load balancer provides an `X-Request-Id` header, it is preserved.
- If absent, Express generates a new UUID via `crypto.randomUUID()`.
- The correlation ID is logged in all Morgan production request logs:
  ```
  172.18.0.1 - - [10/Oct/2026:21:00:00 +0000] "GET /api/complaints HTTP/1.1" 200 83149 "-" "Mozilla/5.0" [req_id=f47ac10b-58cc-4372-a567-0e02b2c3d479] 12.43 ms
  ```

---

## 6. Circuit Breaker & High-Availability Failover

To prevent cascading failures when the Python Analytics service undergoes maintenance or heavy compute:
1. **5-Second Circuit Breaker**: If Python FastAPI fails or times out (1500ms threshold), Express trips the circuit breaker for 5,000 milliseconds.
2. **Sub-15ms Memory Fallback**: Express serves cached analytical KPIs and charts directly from an in-memory stat-validated cache.
3. **Automatic Healing**: Once the cooldown expires, Express probes Python FastAPI on the next request. If healthy, the circuit resets to `CLOSED`.

---

## 7. Database Migrations & Disaster Recovery

### Non-Destructive Migrations
To execute database schema migrations without data loss:
```bash
docker compose exec backend npm run migrate
```
To check migration status:
```bash
docker compose exec backend npm run migrate:status
```

### Automated Database Backup & Restore
To perform an online physical database backup:
```bash
docker compose exec backend npm run db:backup
```
This writes a compressed/SQL snapshot to `database/backups/zencity_backup_<timestamp>.sql`.

To restore from the most recent backup:
```bash
docker compose exec backend npm run db:restore
```
*(In production, requires `CONFIRM_DESTRUCTIVE_RESTORE=yes_restore_database`)*.

Refer to [`database/BACKUP_AND_RESTORE.md`](database/BACKUP_AND_RESTORE.md) for full point-in-time recovery (PITR) and manual `pg_dump` procedures.

---

## 8. Graceful Shutdown & Zero-Downtime Upgrades

The Express server registers `SIGTERM` and `SIGINT` signal handlers:
1. Stops accepting new inbound HTTP requests.
2. Waits up to 10,000 milliseconds for active client connections to complete.
3. Drains the PostgreSQL connection pool (`pool.end()`).
4. Closes background file descriptors and terminates cleanly with exit code 0.

### Performing a Rolling Update
```bash
# Pull new images or rebuild
docker compose build backend

# Recreate backend container without downtime
docker compose up -d --no-deps --build backend
```

---

## 9. Production Security Hardening Checklist

- [x] **Non-Root Containers**: Node (`USER node`), Python (`USER appuser`), Nginx (`nginx:alpine`).
- [x] **Container Isolation**: Dedicated bridge network (`zencity-network`) with no exposed database ports in production host network.
- [x] **Rate Limiting**: IP-based sliding window rate limits (500 req/15min for general API, 50 req/15min for auth).
- [x] **Security Headers**: `Helmet` in Express; `X-Frame-Options`, `X-Content-Type-Options`, `X-XSS-Protection` in Nginx.
- [x] **CORS Origin Lockdown**: Dynamic validation rejecting unauthorized origins in `production` mode.
- [x] **Path Traversal Defense**: Baseline sanitization preventing directory escape on static chart and file delivery.
- [x] **Secrets Hygiene**: `.dockerignore` excludes all `.env` files, tests, and temporary artifacts from image layers.

---

## 10. Cloud PaaS Deployment Guide (Live Demo Hosting)

ZenCity is designed to deploy smoothly across modern cloud application platforms:

### Option A: Render (Zero-Config Blueprint)
1. Fork or push the clean repository to GitHub.
2. In Render Dashboard, click **New +** → **Blueprint**.
3. Connect your repository. Render reads `render.yaml` and provisions:
   - PostgreSQL Database instance
   - Python FastAPI Analytics Engine
   - Express Node.js Backend API
   - React Vite Static Web App
4. Database credentials, `JWT_SECRET` and `INTERNAL_SERVICE_KEY` are generated and linked automatically. Render asks for three values when the blueprint is applied; enter full absolute URLs:
   - `PYTHON_API_URL` (backend): `https://zencity-analytics.onrender.com`
   - `CLIENT_URL` (backend, CORS + reset links): `https://zencity-frontend.onrender.com`
   - `VITE_API_URL` (frontend, build time): `https://zencity-backend.onrender.com/api`

   If Render gives a service a different hostname (name already taken), use that hostname instead.
5. The blueprint deploys the **demo**: `ALLOW_PRODUCTION_SEED=true` lets the backend build load `seed.sql` (demo `password123` accounts). For a real deployment set it to `false`, remove `npm run seed` from the backend `buildCommand`, and run `npm run create-admin` from the Render shell.
6. Uploaded photos live on the instance disk, which Render resets on every deploy or restart, so they do not survive redeploys.

### Option B: Railway
1. Install the Railway CLI or use the web dashboard at [railway.app](https://railway.app).
2. Create a new project and add:
   - **PostgreSQL**: Standard database plugin.
   - **Backend Service**: Set root directory to `backend`, start command `npm run migrate && node server.js`. For a demo, set `ALLOW_PRODUCTION_SEED=true` and add `npm run seed` before `node server.js`; otherwise create an admin with `npm run create-admin`.
   - **Analytics Service**: Set root directory to `data_visualization`, start command `python main.py && uvicorn api:app --host 0.0.0.0 --port $PORT`.
   - **Frontend Service**: Set root directory to `frontend`, build command `npm run build`, output `./dist`.
3. Provide environment variables matching `.env.example`.

### Option C: Fly.io
1. Authenticate with Fly CLI: `fly auth login`.
2. Launch database: `fly postgres create --name zencity-db`.
3. Deploy services using the multi-stage Dockerfiles:
   ```bash
   fly launch --dockerfile ./backend/Dockerfile --name zencity-backend
   fly launch --dockerfile ./data_visualization/Dockerfile --name zencity-analytics
   fly launch --dockerfile ./frontend/Dockerfile --name zencity-frontend
   ```
4. Set production secrets via CLI:
   ```bash
   fly secrets set JWT_SECRET="your_secure_secret" INTERNAL_SERVICE_KEY="your_internal_key"
   ```


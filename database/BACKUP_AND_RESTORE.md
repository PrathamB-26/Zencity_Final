# ZenCity Database Administration: Backup, Restore & Migration Runbook

This guide outlines production-grade backup, restoration, disaster recovery, and schema migration procedures for the **ZenCity Smart City Complaint & Analytics Platform** PostgreSQL database (`zencity_db`).

---

## 1. Database Architecture Summary

- **Database Engine**: PostgreSQL 15+ (Alpine container or managed cloud RDS/Cloud SQL)
- **Database Name**: `zencity_db`
- **Default Port**: `5432`
- **Default User**: `postgres`
- **Normalized Schema (3NF)**:
  1. `departments` (Municipal administrative departments)
  2. `wards` (Administrative zones with geographical bounds)
  3. `users` (RBAC: CITIZEN, OFFICER, ADMIN)
  4. `categories` (Categorized civic issue taxonomy)
  5. `complaints` (Civic complaint tickets with spatial coordinates & SLAs)
  6. `complaint_status_history` (Immutable audit trail of ticket transitions)
  7. `feedback` (1-to-1 citizen satisfaction ratings & reviews)
  8. `notifications` (User notification events)
- **Analytical Views**:
  - `monthly_complaint_statistics`
  - `department_performance`
  - `ward_complaint_summary`
  - `complaint_resolution_statistics`
  - `category_statistics`
  - `overdue_complaints`
- **Migration Tracking Table**: `schema_migrations`

---

## 2. Migration System & Safe Seeding

### 2.1 Running Versioned Migrations
ZenCity includes a lightweight, transactional migration runner in `backend/scripts/migrate.js`.
Every migration in `database/migrations/` executes in an atomic transaction (`BEGIN ... COMMIT`) and records its execution in `schema_migrations`.

```bash
# In the backend directory:
npm run migrate

# Inspect migration status (Applied vs Pending):
npm run migrate:status
```

### 2.2 Safe, Idempotent Seeding & Production Guardrails
The seed data file (`database/seed.sql`) utilizes `ON CONFLICT DO NOTHING` across all records. Running the seed command multiple times is safe and will not throw unique constraint violations or produce duplicate rows.

In production mode (`NODE_ENV=production`), `npm run seed` strictly refuses to execute unless explicitly authorized via `ALLOW_PRODUCTION_SEED=true`, preventing mock citizens and demo complaints from accidentally entering live databases.

```bash
# In the backend directory:
npm run seed

# To explicitly seed production if authorized:
ALLOW_PRODUCTION_SEED=true npm run seed
```

### 2.3 Intentional Environment Reset (Guarded Teardown)
To wipe tables, views, and migration records for clean development teardowns:
```bash
# In the backend directory (guarded against production):
npm run db:reset
```
*Production Protection:* In production (`NODE_ENV=production`), `npm run db:reset` aborts immediately unless `CONFIRM_DESTRUCTIVE_RESET=yes_destroy_production_database` is explicitly passed.

---

## 3. Database Backup Procedures

### 3.1 Custom Compressed Format (`.dump` - Recommended)
The PostgreSQL custom format (`-Fc`) is compressed, allows selective restoration of specific tables/schemas, and supports multi-threaded parallel restoration.

```bash
# Full database backup
pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER -d zencity_db -Fc \
  -f "zencity_backup_$(date +%Y%m%d_%H%M%S).dump"
```

### 3.2 Plain-Text SQL Script Format (`.sql`)
Useful for human-readable audit checks or database engines that require raw SQL scripts:

```bash
pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER -d zencity_db -Fp \
  -f "zencity_backup_$(date +%Y%m%d_%H%M%S).sql"
```

### 3.3 Schema-Only Backup
Captures DDL definitions, tables, constraints, and views without any sensitive user data:

```bash
pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER -d zencity_db -s -Fc \
  -f "zencity_schema_only_$(date +%Y%m%d).dump"
```

### 3.4 Data-Only Backup
Captures row data without regenerating table schemas or index definitions:

```bash
pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER -d zencity_db -a -Fc \
  -f "zencity_data_only_$(date +%Y%m%d).dump"
```

### 3.5 Specific Table Backup (Audit & Compliance)
To back up only critical audit records (`complaints` and `complaint_status_history`):

```bash
pg_dump -h $DB_HOST -p $DB_PORT -U $DB_USER -d zencity_db \
  -t complaints -t complaint_status_history -Fc \
  -f "zencity_complaints_audit_$(date +%Y%m%d).dump"
```

---

## 4. Restoration Procedures

### 4.1 Dry-Run & Listing Backup Contents
Before modifying the active database, inspect the archive metadata:

```bash
pg_restore --list zencity_backup.dump
```

### 4.2 Staging Verification Procedure (Zero Production Risk)
Always verify restores into an isolated staging database before restoring in production:

```bash
# 1. Create temporary staging database
createdb -h $DB_HOST -U $DB_USER zencity_db_verification

# 2. Restore archive
pg_restore -h $DB_HOST -U $DB_USER -d zencity_db_verification -v zencity_backup.dump

# 3. Verify record counts
psql -h $DB_HOST -U $DB_USER -d zencity_db_verification -c "SELECT COUNT(*) FROM complaints;"
psql -h $DB_HOST -U $DB_USER -d zencity_db_verification -c "SELECT COUNT(*) FROM users;"

# 4. Clean up staging database
dropdb -h $DB_HOST -U $DB_USER zencity_db_verification
```

### 4.3 Full Database Restoration
To restore a custom format dump with clean table drop and recreation:

```bash
pg_restore -h $DB_HOST -p $DB_PORT -U $DB_USER -d zencity_db \
  --clean --if-exists -v zencity_backup.dump
```

### 4.4 Plain-Text SQL Script Restoration
```bash
psql -h $DB_HOST -p $DB_PORT -U $DB_USER -d zencity_db -f zencity_backup.sql
```

---

## 5. Dockerized Operations (Matching `docker-compose.yml`)

When running inside the project's Docker containerized stack (`zencity-postgres`):

```bash
# 1. Execute Backup from Host
docker exec -t zencity-postgres pg_dump -U postgres -d zencity_db -Fc > ./backups/zencity_latest.dump

# 2. Execute Restore from Host
docker exec -i zencity-postgres pg_restore -U postgres -d zencity_db --clean --if-exists < ./backups/zencity_latest.dump

# 3. Check Database Connection & Table Counts
docker exec -it zencity-postgres psql -U postgres -d zencity_db -c "\dt"
```

---

## 6. Automated Backup Strategy & Retention

For production deployments on Linux VMs / cloud environments, schedule the following automated cron task:

```bash
#!/usr/bin/env bash
# /etc/cron.daily/zencity_backup.sh
set -euo pipefail

BACKUP_DIR="/var/backups/zencity"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="${BACKUP_DIR}/zencity_${TIMESTAMP}.dump"
RETENTION_DAYS=14

mkdir -p "${BACKUP_DIR}"

# Run pg_dump
PGPASSWORD="${DB_PASSWORD}" pg_dump -h localhost -U postgres -d zencity_db -Fc -f "${BACKUP_FILE}"

# Remove backups older than retention window
find "${BACKUP_DIR}" -type f -name "zencity_*.dump" -mtime +"${RETENTION_DAYS}" -delete

echo "[$(date)] ZenCity backup created successfully at ${BACKUP_FILE}"
```

---

## 7. Point-In-Time Recovery (PITR) Guidelines

For high-availability production clusters:
1. Enable WAL archiving in `postgresql.conf`:
   ```conf
   wal_level = replica
   archive_mode = on
   archive_command = 'test ! -f /mnt/wal_archive/%f && cp %p /mnt/wal_archive/%f'
   ```
2. Take periodic base backups with `pg_basebackup`:
   ```bash
   pg_basebackup -h localhost -U postgres -D /mnt/base_backups/$(date +%Y%m%d) -Ft -z -P
   ```
3. To recover to a precise timestamp:
   - Extract the base backup.
   - Configure `recovery.signal` and `recovery_target_time = '2026-10-09 14:30:00 UTC'`.
   - Start PostgreSQL and allow WAL replay to stop at the target milestone.

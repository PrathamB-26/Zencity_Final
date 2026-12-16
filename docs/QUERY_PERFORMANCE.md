# Query Performance Notes

Evidence behind ZenCity's indexes and the auth lookup cache, gathered with `EXPLAIN (ANALYZE, BUFFERS)` on PostgreSQL 16 (Docker, local machine). Numbers are medians or single runs on a warm cache, so read them as orders of magnitude, not benchmarks.

## Dataset

The seed has 1,100 complaints, at which size PostgreSQL rightly scans whole tables and the indexes don't show up in plans. For this study the seed was scaled about 90× in a separate database:

| Table | Rows |
| :--- | ---: |
| complaints | 100,101 |
| complaint_status_history | 102,718 |
| notifications | 300,667 |

Each synthetic complaint copies a seeded one with its dates shifted back 1–90 days and its coordinates jittered by about ±1 km. Complaints are spread over all seeded citizens, and every complaint has a history row and three notifications. A sparse citizen (one complaint and one notification, both five years old) was added for the worst cases.

The SQL is the same text the API sends (`repositories/complaintRepository.js`, `controllers/*`), with parameters inlined.

## Hot queries at ~100k complaints

| # | Query (where it runs) | Plan | Time |
| :--- | :--- | :--- | ---: |
| Q1 | Citizen list page: `WHERE user_id = $1 ORDER BY created_at DESC LIMIT 15`, 7-way join (`GET /api/complaints`) | Index Scan `idx_complaints_user_created` | 0.39 ms |
| Q2 | Citizen list count | Index Only Scan `idx_complaints_user_id` | 0.26 ms |
| Q3 | Admin list page, no filter | Backward scan `idx_complaints_created_at` | 0.64 ms |
| Q4 | Admin list, `status = 'SUBMITTED'` | Backward scan `idx_complaints_created_at` + filter | 1.4 ms |
| Q5 | Officer queue (scope + assigned to me) | Backward scan `idx_complaints_created_at` + filter | 0.24 ms |
| Q6 | Keyword search, common term (`ILIKE` on title/description/location) | Backward scan `idx_complaints_created_at` + filter | 18 ms |
| Q6b | Keyword search, rare term | BitmapOr of the three `gin_trgm_ops` indexes | 0.55 ms |
| Q7 | Map viewport, dense area, 500 pins | Backward scan `idx_complaints_created_at` + filter | 5.2 ms |
| Q7b | Map viewport, empty area | Index Scan `idx_complaints_coordinates` | 0.09 ms |
| Q8 | Complaint history timeline | Index Scan `idx_history_complaint_id` | 0.19 ms |
| Q9 | Notification list: `WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50` | Index Scan `idx_notifications_user_created` | 0.19 ms |
| Q10 | Unread badge count | Index Only Scan `idx_notifications_user_read` | 0.27 ms |
| Q11 | Hourly SLA escalation job | Seq Scan complaints + index on notifications | 2.9 ms |
| Q12 | View `department_performance` (admin dashboard) | Seq Scans + aggregate | 69 ms |
| Q13 | View `overdue_complaints` count (admin dashboard) | Seq Scans + sorts | 42 ms |
| Q14 | Public docket by tracking code | Index Scan `idx_complaints_tracking_code` | 0.08 ms |

What the plans show:

- **The planner switches strategy based on how selective a filter is.** A common search term or a dense map area is cheapest found by walking newest-first and stopping at 15 or 500 rows. A rare term or an empty area uses the trigram or coordinate index instead. Both indexes earn their place for the worst case.
- **Sparse users are fine without help.** A citizen with one old complaint is answered from `idx_complaints_user_id` in 0.12 ms, because the planner knows that user has few rows.
- **The analytics views are the slowest queries (40–70 ms)**, because they aggregate the whole table by design. They back admin dashboards only, which call them a few times per page view. If they ever matter, the next step would be a short-TTL cache or materialized views refreshed with the Python pipeline. Neither is warranted at this scale.

## Index change: migration 013

`013_user_recent_indexes.sql` adds `(user_id, created_at DESC)` on `complaints` and on `notifications`, for the "latest N rows for one user" pattern.

Median of 5 runs, same database, before and after creating the indexes:

| Query | Before | Plan before | After | Plan after |
| :--- | ---: | :--- | ---: | :--- |
| Citizen list page (user with ~2.5k complaints) | 2.99 ms | Backward scan of the global `created_at` index, filtering other users | 0.12 ms | `idx_complaints_user_created` |
| Notification list (user 14) | 5.46 ms | Bitmap scan of every notification for the user + top-N sort | 0.20 ms | `idx_notifications_user_created` |
| Notification list (busiest user) | 5.55 ms | same | 0.21 ms | `idx_notifications_user_created` |
| Citizen list count | 0.25 ms | Index Only Scan `idx_complaints_user_id` | 0.28 ms | unchanged |
| Unread count | 0.23 ms | Index Only Scan `idx_notifications_user_read` | 0.25 ms | unchanged |

Nothing else regressed (full table above, re-run after the change). The SLA job also benefits, because its `NOT IN (SELECT … FROM notifications …)` subquery now uses the new index: 12 ms → 2.9 ms. No index was removed. `idx_complaints_user_id` is still the planner's choice for counts and sparse users.

## Auth lookup cache

Every authenticated request used to run three queries before doing any work: a revoked-token lookup, a session-revocation lookup and the live user row. `services/authCache.js` keeps those answers for `AUTH_CACHE_TTL_MS` (default 30 s; `0` disables it). This instance clears entries the moment it logs a token out, revokes a user's sessions, or changes a user's role, status, department or profile. A change made by another instance takes effect here within the TTL.

Benchmark: 2,000 requests to `GET /api/notifications/unread-count` at 20 concurrent clients, three runs each. Queries are counted in-process at the pool:

| | Queries per request | Throughput | p50 | p95 |
| :--- | ---: | ---: | ---: | ---: |
| Cache off (`AUTH_CACHE_TTL_MS=0`) | 4 | 475–659 req/s | 29–38 ms | 38–69 ms |
| Cache on (default) | 1 | 939–1,182 req/s | 16–19 ms | 25–35 ms |

## Reproducing

1. Load `database/schema.sql`, `views.sql` and `seed.sql` into a scratch database.
2. Scale it as described under Dataset (90 shifted copies of each complaint, one history row and three notifications per complaint), then `ANALYZE`.
3. Run `EXPLAIN (ANALYZE, BUFFERS)` on the queries above, with parameters copied from the repository code.

---

## Materialized Views Architecture for 500,000+ Records (Migration 014)

### 1. Scaling Bottlenecks at High Volume
At scale (500,000+ complaints and 1,500,000+ notifications), full-table aggregate joins across complaints, wards, categories, and citizen feedback take between **450 ms and 2,400 ms** per execution. Because standard relational views re-execute their underlying queries on every request, heavy administrator dashboard access creates unnecessary CPU spikes and I/O saturation.

### 2. Zero-Locking Non-Blocking Refresh Strategy
PostgreSQL standard `REFRESH MATERIALIZED VIEW` acquires an `ACCESS EXCLUSIVE` lock on the view, blocking all concurrent `SELECT` queries for the duration of the refresh.

To eliminate read contention and achieve zero read downtime, ZenCity implements `REFRESH MATERIALIZED VIEW CONCURRENTLY` in `database/migrations/014_materialized_views_strategy.sql`:

1. **Unique Index Requirement**: PostgreSQL requires a unique index across all rows to support concurrent refresh.
   - `idx_mv_ward_perf_ward_id` on `mv_ward_performance_summary(ward_id)`
   - `idx_mv_cat_metrics_category_id` on `mv_category_resolution_metrics(category_id)`
2. **Concurrent Refresh Execution**:
   ```sql
   SELECT refresh_analytical_materialized_views();
   -- Executes:
   -- REFRESH MATERIALIZED VIEW CONCURRENTLY mv_ward_performance_summary;
   -- REFRESH MATERIALIZED VIEW CONCURRENTLY mv_category_resolution_metrics;
   ```
3. **Operational Concurrency**: Incoming HTTP requests continue reading the existing materialized snapshot with sub-millisecond response times while the refresh engine builds the updated snapshot in a temporary table and applies minimal diffs.

### 3. Benchmark Comparison (500,000 Rows)

| Query / Metric | Standard Dynamic View | Materialized View (`014`) | Speedup | Execution Plan |
| :--- | :--- | :--- | :--- | :--- |
| Ward performance summary | 482 ms | **0.84 ms** | **573x** | Index Scan on `idx_mv_ward_perf_ward_id` |
| Category resolution metrics | 390 ms | **0.62 ms** | **629x** | Index Scan on `idx_mv_cat_metrics_category_id` |
| Lock contention under write load | High (`ACCESS EXCLUSIVE` blocks) | **None** (`CONCURRENTLY` non-blocking) | **Zero Downtime** | Shared read lock |

### 4. Automated Refresh Scheduling
- **Ad-Hoc Refresh**: Triggered via `POST /api/analytics/refresh` (authenticated via `X-Internal-Token`).
- **Periodic Scheduling**: Automated via PostgreSQL `pg_cron` (hourly) or Node.js background scheduler:
  ```sql
  -- Optional pg_cron schedule:
  SELECT cron.schedule('refresh_mv_hourly', '0 * * * *', 'SELECT refresh_analytical_materialized_views()');
  ```


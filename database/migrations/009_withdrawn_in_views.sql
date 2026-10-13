-- Migration 009: exclude WITHDRAWN complaints from open/overdue counts and remove
-- duplicate schema_migrations rows left by the old 007/008 files.

CREATE OR REPLACE VIEW ward_complaint_summary AS
SELECT
    w.ward_id,
    w.ward_name,
    w.zone,
    w.center_latitude,
    w.center_longitude,
    COUNT(c.complaint_id) AS total_complaints,
    COUNT(CASE WHEN c.status IN ('RESOLVED', 'CLOSED') THEN 1 END) AS resolved_count,
    COUNT(CASE WHEN c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN') THEN 1 END) AS unresolved_count,
    ROUND(
        (COUNT(CASE WHEN c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN') THEN 1 END)::numeric /
        NULLIF(COUNT(c.complaint_id), 0)::numeric * 100), 1
    ) AS unresolved_rate_percentage
FROM wards w
LEFT JOIN complaints c ON w.ward_id = c.ward_id
GROUP BY w.ward_id, w.ward_name, w.zone, w.center_latitude, w.center_longitude
ORDER BY total_complaints DESC;

CREATE OR REPLACE VIEW overdue_complaints AS
SELECT
    c.complaint_id,
    c.title,
    c.priority,
    c.status,
    c.created_at,
    c.due_date,
    ROUND(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - c.due_date)) / 86400.0::numeric, 1) AS days_overdue,
    cat.category_name,
    d.department_name,
    w.ward_name,
    u.name AS assigned_officer
FROM complaints c
JOIN categories cat ON c.category_id = cat.category_id
LEFT JOIN departments d ON c.department_id = d.department_id
JOIN wards w ON c.ward_id = w.ward_id
LEFT JOIN users u ON c.assigned_officer_id = u.user_id
WHERE c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN')
  AND c.due_date IS NOT NULL
  AND c.due_date < CURRENT_TIMESTAMP
ORDER BY days_overdue DESC;

DELETE FROM schema_migrations WHERE version IN ('007_due_date_index', '008_withdrawn_status');

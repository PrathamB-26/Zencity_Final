const db = require('../config/db');
const { addScopeCondition } = require('../services/complaintScope');

const ALLOWED_STATUSES = new Set(['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN']);
const ALLOWED_PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);

const positiveIntOrNull = (v) => {
  const n = parseInt(v, 10);
  return !Number.isNaN(n) && n > 0 ? n : null;
};

exports.getMapComplaints = async (req, res) => {
  const {
    status,
    category_id,
    priority,
    ward_id,
    limit = 500,
    bounds_north,
    bounds_south,
    bounds_east,
    bounds_west,
  } = req.query;
  const safeLimit = Math.min(1000, Math.max(1, parseInt(limit, 10) || 500));
  const safeStatus = status && ALLOWED_STATUSES.has(String(status).toUpperCase()) ? String(status).toUpperCase() : null;
  const safePriority = priority && ALLOWED_PRIORITIES.has(String(priority).toUpperCase()) ? String(priority).toUpperCase() : null;

  const conditions = ['c.latitude IS NOT NULL', 'c.longitude IS NOT NULL'];
  const params = [];

  // Viewport bounding box (ignored unless all four edges are valid coordinates)
  const [bn, bs, be, bw] = [bounds_north, bounds_south, bounds_east, bounds_west].map((v) => parseFloat(v));
  const validBounds = [bn, bs, be, bw].every((n) => !Number.isNaN(n))
    && Math.abs(bn) <= 90 && Math.abs(bs) <= 90 && Math.abs(be) <= 180 && Math.abs(bw) <= 180;
  if (validBounds) {
    params.push(Math.min(bn, bs), Math.max(bn, bs));
    conditions.push(`c.latitude BETWEEN $${params.length - 1} AND $${params.length}`);
    params.push(Math.min(be, bw), Math.max(be, bw));
    conditions.push(`c.longitude BETWEEN $${params.length - 1} AND $${params.length}`);
  }

  // Same visibility rule as the complaint list and detail views
  addScopeCondition(req.user, conditions, params);

  if (safeStatus) {
    params.push(safeStatus);
    conditions.push(`c.status = $${params.length}`);
  }
  if (positiveIntOrNull(category_id)) {
    params.push(positiveIntOrNull(category_id));
    conditions.push(`c.category_id = $${params.length}`);
  }
  if (safePriority) {
    params.push(safePriority);
    conditions.push(`c.priority = $${params.length}`);
  }
  if (positiveIntOrNull(ward_id)) {
    params.push(positiveIntOrNull(ward_id));
    conditions.push(`c.ward_id = $${params.length}`);
  }

  params.push(safeLimit);
  const result = await db.query(
    `SELECT c.complaint_id, c.title, c.description, c.priority, c.status,
            c.latitude, c.longitude, c.location_text, c.created_at,
            cat.category_name, cat.category_group,
            d.department_name,
            w.ward_name, w.zone
     FROM complaints c
     JOIN categories cat ON c.category_id = cat.category_id
     LEFT JOIN departments d ON c.department_id = d.department_id
     JOIN wards w ON c.ward_id = w.ward_id
     WHERE ${conditions.join(' AND ')}
     ORDER BY c.created_at DESC
     LIMIT $${params.length}`,
    params
  );
  res.json({ success: true, count: result.rows.length, data: result.rows });
};

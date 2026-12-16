const db = require('../config/db');
const { addScopeCondition } = require('../services/complaintScope');
const eventBus = require('../services/eventBus');

// SQL for complaints. Every function takes an optional `client` so it can run inside
// a transaction (see db/withTransaction.js); without one it uses the pool.
const run = (client, text, params) => (client || db).query(text, params);

const DETAIL_SELECT = `
  SELECT c.*,
         cat.category_name, cat.category_group,
         d.department_name,
         w.ward_name, w.zone,
         u.name AS citizen_name, u.email AS citizen_email, u.phone AS citizen_phone,
         off.name AS officer_name, off.email AS officer_email,
         f.rating AS feedback_rating, f.comment AS feedback_comment, f.created_at AS feedback_date
  FROM complaints c
  JOIN categories cat ON c.category_id = cat.category_id
  LEFT JOIN departments d ON c.department_id = d.department_id
  JOIN wards w ON c.ward_id = w.ward_id
  JOIN users u ON c.user_id = u.user_id
  LEFT JOIN users off ON c.assigned_officer_id = off.user_id
  LEFT JOIN feedback f ON c.complaint_id = f.complaint_id
`;

const SORT_COLUMNS = { created_at: 'c.created_at', priority: 'c.priority', status: 'c.status', due_date: 'c.due_date' };

async function list(user, filters) {
  const conditions = [];
  const params = [];
  addScopeCondition(user, conditions, params);

  // Officers default to their own queue; assigned=all widens to everything they may see
  if (user.role === 'OFFICER' && filters.assigned !== 'all') {
    params.push(user.userId);
    conditions.push(`c.assigned_officer_id = $${params.length}`);
  }
  for (const [key, column] of [['status', 'status'], ['priority', 'priority'], ['category_id', 'category_id'], ['department_id', 'department_id'], ['ward_id', 'ward_id']]) {
    if (filters[key] !== undefined) {
      params.push(filters[key]);
      conditions.push(`c.${column} = $${params.length}`);
    }
  }
  if (filters.search) {
    // Escape LIKE wildcards so a search for "50%" matches literally
    const pattern = `%${filters.search.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
    const numeric = filters.search.replace(/^#/, '');
    params.push(pattern);
    const textParam = `$${params.length}`;
    const textMatch = `c.title ILIKE ${textParam} OR c.description ILIKE ${textParam} OR c.location_text ILIKE ${textParam}`;
    if (/^\d{1,9}$/.test(numeric)) {
      params.push(parseInt(numeric, 10));
      conditions.push(`(c.complaint_id = $${params.length} OR ${textMatch})`);
    } else {
      conditions.push(`(${textMatch})`);
    }
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const order = `${SORT_COLUMNS[filters.sort_by] || 'c.created_at'} ${filters.sort_order === 'ASC' ? 'ASC' : 'DESC'}`;
  const offset = (filters.page - 1) * filters.limit;

  const countRes = await db.query(`SELECT COUNT(*) FROM complaints c ${where}`, params);
  const rowsRes = await db.query(
    `SELECT c.*,
            cat.category_name, cat.category_group,
            d.department_name,
            w.ward_name, w.zone,
            u.name AS citizen_name,
            off.name AS officer_name,
            f.rating AS citizen_rating
     FROM complaints c
     JOIN categories cat ON c.category_id = cat.category_id
     LEFT JOIN departments d ON c.department_id = d.department_id
     JOIN wards w ON c.ward_id = w.ward_id
     JOIN users u ON c.user_id = u.user_id
     LEFT JOIN users off ON c.assigned_officer_id = off.user_id
     LEFT JOIN feedback f ON c.complaint_id = f.complaint_id
     ${where}
     ORDER BY ${order}
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, filters.limit, offset]
  );
  return { rows: rowsRes.rows, total: parseInt(countRes.rows[0].count, 10) };
}

async function findDetail(id) {
  const res = await db.query(`${DETAIL_SELECT} WHERE c.complaint_id = $1`, [id]);
  return res.rows[0] || null;
}

async function findHistory(id) {
  const res = await db.query(
    `SELECT h.*, u.name AS changer_name, u.role AS changer_role
     FROM complaint_status_history h
     LEFT JOIN users u ON h.changed_by = u.user_id
     WHERE h.complaint_id = $1
     ORDER BY h.changed_at ASC, h.history_id ASC`,
    [id]
  );
  return res.rows;
}

async function findPublicByTrackingCode(code) {
  const res = await db.query(
    `SELECT c.complaint_id, c.tracking_code, c.title, c.priority, c.status, c.due_date,
            c.created_at, c.resolved_at,
            cat.category_name, cat.category_group,
            d.department_name,
            w.ward_name, w.zone
     FROM complaints c
     JOIN categories cat ON c.category_id = cat.category_id
     LEFT JOIN departments d ON c.department_id = d.department_id
     JOIN wards w ON c.ward_id = w.ward_id
     WHERE c.tracking_code = $1`,
    [code]
  );
  const complaint = res.rows[0];
  if (!complaint) return null;
  const hist = await db.query(
    `SELECT h.old_status, h.new_status, h.changed_at, u.role AS changer_role
     FROM complaint_status_history h
     LEFT JOIN users u ON h.changed_by = u.user_id
     WHERE h.complaint_id = $1
     ORDER BY h.changed_at ASC, h.history_id ASC`,
    [complaint.complaint_id]
  );
  return { ...complaint, is_public_view: true, history: hist.rows };
}

async function lockById(client, id) {
  const res = await run(client, 'SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [id]);
  return res.rows[0] || null;
}

async function insert(client, c) {
  const res = await run(
    client,
    `INSERT INTO complaints (
       user_id, category_id, department_id, ward_id, title, description,
       image, location_text, latitude, longitude, priority, status, due_date
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'SUBMITTED', $12)
     RETURNING *`,
    [c.userId, c.categoryId, c.departmentId, c.wardId, c.title, c.description,
      c.image, c.locationText, c.latitude, c.longitude, c.priority, c.dueDate]
  );
  return res.rows[0];
}

// Updates the given columns (keys are trusted column names chosen by the service).
async function update(client, id, fields) {
  const keys = Object.keys(fields);
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(', ');
  const res = await run(client, `UPDATE complaints SET ${sets} WHERE complaint_id = $1 RETURNING *`, [id, ...keys.map((k) => fields[k])]);
  return res.rows[0];
}

async function addHistory(client, { complaintId, oldStatus, newStatus, changedBy, remarks }) {
  await run(
    client,
    `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks)
     VALUES ($1, $2, $3, $4, $5)`,
    [complaintId, oldStatus, newStatus, changedBy, remarks]
  );
}

async function notify(client, userIds, complaintId, type, message) {
  const ids = [...new Set(userIds.filter(Boolean))];
  if (ids.length === 0) return;
  const values = ids.map((_, i) => `($1, $2, $3, $${i + 4})`).join(', ');
  await run(
    client,
    `INSERT INTO notifications (complaint_id, type, message, user_id) VALUES ${values}`,
    [complaintId, type, message, ...ids]
  );
  eventBus.emitNotification(ids, { complaint_id: complaintId, type, message, created_at: new Date().toISOString() });
}

async function activeAdminIds(client) {
  const res = await run(client, "SELECT user_id FROM users WHERE role = 'ADMIN' AND is_active = true");
  return res.rows.map((r) => r.user_id);
}

async function findUser(client, userId) {
  const res = await run(client, 'SELECT user_id, name, email, role, is_active, department_id FROM users WHERE user_id = $1', [userId]);
  return res.rows[0] || null;
}

async function categoryDepartment(client, categoryId) {
  const res = await run(client, 'SELECT default_department_id, is_active FROM categories WHERE category_id = $1', [categoryId]);
  return res.rows[0] || null;
}

async function exists(client, table, column, value) {
  // table/column are fixed strings from the service, never user input
  const res = await run(client, `SELECT 1 FROM ${table} WHERE ${column} = $1`, [value]);
  return res.rows.length > 0;
}

module.exports = {
  list,
  findDetail,
  findHistory,
  findPublicByTrackingCode,
  lockById,
  insert,
  update,
  addHistory,
  notify,
  activeAdminIds,
  findUser,
  categoryDepartment,
  exists,
};

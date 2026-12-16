const db = require('../config/db');
const withTransaction = require('../db/withTransaction');
const authCache = require('../services/authCache');
const eventBus = require('../services/eventBus');

exports.listUsers = async (req, res) => {
  const { role, search, page, limit } = req.valid.query;
  const conditions = [];
  const params = [];

  if (role) {
    params.push(role);
    conditions.push(`u.role = $${params.length}`);
  }
  if (search) {
    params.push(`%${search.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`);
    conditions.push(`(u.name ILIKE $${params.length} OR u.email ILIKE $${params.length})`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const totalRes = await db.query(`SELECT COUNT(*) FROM users u ${whereClause}`, params);
  const total = parseInt(totalRes.rows[0].count, 10);

  const result = await db.query(
    `SELECT u.user_id, u.name, u.email, u.phone, u.role, u.is_active, u.created_at,
            u.department_id, d.department_name
     FROM users u
     LEFT JOIN departments d ON u.department_id = d.department_id
     ${whereClause}
     ORDER BY u.user_id ASC
     LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
    [...params, limit, (page - 1) * limit]
  );

  res.json({
    success: true,
    data: result.rows,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  });
};

exports.listOfficers = async (req, res) => {
  const { department_id } = req.valid.query;
  const params = [];
  let deptFilter = '';
  if (department_id) {
    params.push(department_id);
    deptFilter = 'AND u.department_id = $1';
  }
  const result = await db.query(
    `SELECT u.user_id, u.name, u.email, u.phone, u.department_id, d.department_name,
            COUNT(c.complaint_id) AS active_cases
     FROM users u
     LEFT JOIN departments d ON u.department_id = d.department_id
     LEFT JOIN complaints c ON u.user_id = c.assigned_officer_id AND c.status IN ('ASSIGNED', 'IN_PROGRESS')
     WHERE u.role = 'OFFICER' AND u.is_active = true ${deptFilter}
     GROUP BY u.user_id, d.department_name
     ORDER BY u.name ASC`,
    params
  );
  res.json({ success: true, data: result.rows });
};

// Hands an officer's open cases back to dispatch when they can no longer work them:
// deactivated, no longer an OFFICER, or moved to another department.
async function releaseOfficerCases(client, officerId, adminId, reason) {
  const open = await client.query(
    `SELECT complaint_id, status, user_id FROM complaints
      WHERE assigned_officer_id = $1 AND status IN ('ASSIGNED', 'IN_PROGRESS')
      FOR UPDATE`,
    [officerId]
  );
  for (const c of open.rows) {
    await client.query(
      "UPDATE complaints SET assigned_officer_id = NULL, status = 'SUBMITTED' WHERE complaint_id = $1",
      [c.complaint_id]
    );
    await client.query(
      `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks)
       VALUES ($1, $2, 'SUBMITTED', $3, $4)`,
      [c.complaint_id, c.status, adminId, `Returned for reassignment: ${reason}.`]
    );
  }
  if (open.rows.length > 0) {
    const admins = await client.query("SELECT user_id FROM users WHERE role = 'ADMIN' AND is_active = true");
    const adminIds = admins.rows.map((a) => a.user_id);
    for (const a of admins.rows) {
      await client.query(
        `INSERT INTO notifications (user_id, complaint_id, type, message) VALUES ($1, NULL, 'REASSIGNMENT_NEEDED', $2)`,
        [a.user_id, `${open.rows.length} complaint(s) need a new officer: ${reason}.`]
      );
    }
    eventBus.emitNotification(adminIds, {
      complaint_id: null,
      type: 'REASSIGNMENT_NEEDED',
      message: `${open.rows.length} complaint(s) need a new officer: ${reason}.`,
      created_at: new Date().toISOString(),
    });
  }
  return open.rows.length;
}

exports.updateUserStatus = async (req, res) => {
  const targetUserId = req.valid.params.id;
  const { is_active, role, department_id } = req.valid.body;
  const adminId = req.user.userId;

  // Prevent administrator from deactivating or demoting their own account
  if (adminId === targetUserId && (is_active === false || (role && role !== 'ADMIN'))) {
    return res.status(400).json({ success: false, message: 'Administrators cannot deactivate or demote their own account.' });
  }

  const outcome = await withTransaction(async (client) => {
    const currentRes = await client.query('SELECT user_id, role, is_active, department_id FROM users WHERE user_id = $1 FOR UPDATE', [targetUserId]);
    const current = currentRes.rows[0];
    if (!current) return null;

    const fields = {};
    if (is_active !== undefined) fields.is_active = is_active;
    if (role) fields.role = role;
    if (department_id !== undefined) fields.department_id = department_id;
    const keys = Object.keys(fields);
    if (keys.length > 0) {
      await client.query(
        `UPDATE users SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE user_id = $1`,
        [targetUserId, ...keys.map((k) => fields[k])]
      );
    }

    const next = { ...current, ...fields };
    let released = 0;
    if (current.role === 'OFFICER') {
      const reason = !next.is_active ? 'officer account deactivated'
        : next.role !== 'OFFICER' ? 'officer role removed'
          : next.department_id !== current.department_id ? 'officer moved to another department'
            : null;
      if (reason) released = await releaseOfficerCases(client, targetUserId, adminId, reason);
    }
    return { released };
  });

  if (!outcome) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  // Role, status and department are read by authenticateToken; drop this instance's cached copy
  authCache.invalidateUser(targetUserId);
  // No session revocation needed: authenticateToken reloads role and is_active from the
  // database on every request, so the change applies to existing tokens immediately.

  res.json({
    success: true,
    message: outcome.released > 0
      ? `User updated. ${outcome.released} open complaint(s) were returned for reassignment.`
      : 'User updated successfully.',
    released_complaints: outcome.released,
  });
};

const db = require('../config/db');
const cache = require('../config/cache');

const CACHE_KEY = 'ref:departments';

exports.listDepartments = async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  const cached = cache.get(CACHE_KEY);
  if (cached) {
    return res.json({ success: true, data: cached });
  }
  // Aggregate complaints and officers in separate subqueries. Joining both tables
  // directly multiplies the rows (complaints x officers) and inflates every count.
  const result = await db.query(`
    SELECT d.*,
           COALESCE(c.total_complaints, 0) AS total_complaints,
           COALESCE(c.resolved_count, 0) AS resolved_count,
           COALESCE(o.officer_count, 0) AS officer_count
    FROM departments d
    LEFT JOIN (
      SELECT department_id,
             COUNT(*) AS total_complaints,
             COUNT(*) FILTER (WHERE status IN ('RESOLVED', 'CLOSED')) AS resolved_count
      FROM complaints
      GROUP BY department_id
    ) c ON c.department_id = d.department_id
    LEFT JOIN (
      SELECT department_id, COUNT(*) AS officer_count
      FROM users
      WHERE role = 'OFFICER'
      GROUP BY department_id
    ) o ON o.department_id = d.department_id
    ORDER BY d.department_id ASC;
  `);
  cache.set(CACHE_KEY, result.rows, 5 * 60 * 1000);
  res.json({ success: true, data: result.rows });
};

exports.createDepartment = async (req, res) => {
  const { department_name, description } = req.valid.body;
  try {
    const result = await db.query(
      'INSERT INTO departments (department_name, description) VALUES ($1, $2) RETURNING *',
      [department_name, description]
    );
    cache.invalidate(CACHE_KEY);
    res.status(201).json({
      success: true,
      message: `Department "${department_name}" created successfully.`,
      data: { ...result.rows[0], total_complaints: 0, resolved_count: 0, officer_count: 0 },
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'A department with this name already exists.' });
    }
    throw err;
  }
};

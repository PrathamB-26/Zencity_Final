const db = require('../config/db');
const cache = require('../config/cache');

const CACHE_KEY = 'ref:wards';

exports.listWards = async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  const cached = cache.get(CACHE_KEY);
  if (cached) {
    return res.json({ success: true, data: cached });
  }
  const result = await db.query(`
    SELECT w.*,
           COUNT(c.complaint_id) AS total_complaints,
           COUNT(CASE WHEN c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN') THEN 1 END) AS unresolved_count
    FROM wards w
    LEFT JOIN complaints c ON w.ward_id = c.ward_id
    GROUP BY w.ward_id
    ORDER BY w.ward_id ASC;
  `);
  cache.set(CACHE_KEY, result.rows, 5 * 60 * 1000);
  res.json({ success: true, data: result.rows });
};

exports.createWard = async (req, res) => {
  const { ward_name, zone, center_latitude, center_longitude } = req.valid.body;
  try {
    const result = await db.query(
      `INSERT INTO wards (ward_name, zone, center_latitude, center_longitude)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [ward_name, zone, center_latitude, center_longitude]
    );
    cache.invalidate(CACHE_KEY);
    res.status(201).json({
      success: true,
      message: `Ward "${ward_name}" created successfully.`,
      data: { ...result.rows[0], total_complaints: 0, unresolved_count: 0 },
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'A ward with this name already exists.' });
    }
    throw err;
  }
};

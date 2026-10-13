const db = require('../config/db');
const cache = require('../config/cache');

exports.listWards = async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=60');
    const CACHE_KEY = 'ref:wards';
    const cached = cache.get(CACHE_KEY);
    if (cached) {
      return res.json({ success: true, data: cached });
    }
    if (db.isPostgresAvailable()) {
      const result = await db.query(`
        SELECT w.*,
               COUNT(c.complaint_id) AS total_complaints,
               COUNT(CASE WHEN c.status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED') THEN 1 END) AS unresolved_count
        FROM wards w
        LEFT JOIN complaints c ON w.ward_id = c.ward_id
        GROUP BY w.ward_id
        ORDER BY w.ward_id ASC;
      `);
      cache.set(CACHE_KEY, result.rows, 5 * 60 * 1000);
      return res.json({ success: true, data: result.rows });
    } else {
      const mDb = db.getMemoryDb();
      const list = mDb.wards.map((w) => {
        const comps = mDb.complaints.filter((c) => c.ward_id === w.ward_id);
        const unresolved = comps.filter((c) => !['RESOLVED', 'CLOSED', 'REJECTED'].includes(c.status)).length;
        return {
          ...w,
          total_complaints: comps.length,
          unresolved_count: unresolved,
        };
      });
      cache.set(CACHE_KEY, list, 5 * 60 * 1000);
      return res.json({ success: true, data: list });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error retrieving wards.' });
  }
};

exports.createWard = async (req, res) => {
  try {
    const { ward_name, zone, center_latitude, center_longitude } = req.body;
    if (!ward_name || !zone || center_latitude === undefined || center_longitude === undefined) {
      return res.status(422).json({
        success: false,
        message: 'Ward name, zone, center_latitude, and center_longitude are required.',
      });
    }

    const trimmedName = String(ward_name).trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return res.status(422).json({
        success: false,
        message: 'Ward name must be between 2 and 100 characters.',
      });
    }

    const trimmedZone = String(zone).trim();
    if (trimmedZone.length < 2 || trimmedZone.length > 50) {
      return res.status(422).json({
        success: false,
        message: 'Zone must be between 2 and 50 characters.',
      });
    }

    const lat = parseFloat(center_latitude);
    const lng = parseFloat(center_longitude);

    if (Number.isNaN(lat) || lat < -90 || lat > 90) {
      return res.status(422).json({
        success: false,
        message: 'center_latitude must be a valid float between -90 and 90.',
      });
    }

    if (Number.isNaN(lng) || lng < -180 || lng > 180) {
      return res.status(422).json({
        success: false,
        message: 'center_longitude must be a valid float between -180 and 180.',
      });
    }

    if (db.isPostgresAvailable()) {
      const result = await db.query(
        `INSERT INTO wards (ward_name, zone, center_latitude, center_longitude)
         VALUES ($1, $2, $3, $4)
         RETURNING *;`,
        [trimmedName, trimmedZone, lat, lng]
      );
      cache.invalidate('ref:wards');
      return res.status(201).json({
        success: true,
        message: `Ward "${trimmedName}" created successfully.`,
        data: {
          ...result.rows[0],
          total_complaints: 0,
          unresolved_count: 0,
        },
      });
    } else {
      const mDb = db.getMemoryDb();
      const existing = mDb.wards.find(
        (w) => w.ward_name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (existing) {
        return res.status(409).json({ success: false, message: 'A ward with this name already exists.' });
      }

      const newWard = {
        ward_id: mDb.wards.length + 1,
        ward_name: trimmedName,
        zone: trimmedZone,
        center_latitude: lat,
        center_longitude: lng,
        created_at: new Date().toISOString(),
      };
      mDb.wards.push(newWard);

      cache.invalidate('ref:wards');
      return res.status(201).json({
        success: true,
        message: `Ward "${trimmedName}" created successfully.`,
        data: {
          ...newWard,
          total_complaints: 0,
          unresolved_count: 0,
        },
      });
    }
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'A ward with this name already exists.' });
    }
    console.error('Create ward error:', err);
    res.status(500).json({ success: false, message: 'Error creating ward.' });
  }
};

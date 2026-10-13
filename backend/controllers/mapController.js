const db = require('../config/db');

exports.getMapComplaints = async (req, res) => {
  try {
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

    const ALLOWED_STATUSES = new Set(['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED']);
    const ALLOWED_PRIORITIES = new Set(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']);
    const safeStatus = (status && ALLOWED_STATUSES.has(String(status).toUpperCase())) ? String(status).toUpperCase() : null;
    const safePriority = (priority && ALLOWED_PRIORITIES.has(String(priority).toUpperCase())) ? String(priority).toUpperCase() : null;

    // Viewport spatial boundary parsing & validation
    let hasValidBounds = false;
    let north, south, east, west;
    if (
      bounds_north !== undefined &&
      bounds_south !== undefined &&
      bounds_east !== undefined &&
      bounds_west !== undefined
    ) {
      const bn = parseFloat(bounds_north);
      const bs = parseFloat(bounds_south);
      const be = parseFloat(bounds_east);
      const bw = parseFloat(bounds_west);

      if (
        !Number.isNaN(bn) && !Number.isNaN(bs) && !Number.isNaN(be) && !Number.isNaN(bw) &&
        bn >= -90 && bn <= 90 && bs >= -90 && bs <= 90 &&
        be >= -180 && be <= 180 && bw >= -180 && bw <= 180
      ) {
        hasValidBounds = true;
        north = Math.max(bn, bs);
        south = Math.min(bn, bs);
        east = Math.max(be, bw);
        west = Math.min(be, bw);
      }
    }

    const userRole = req.user?.role;
    const userId = req.user?.userId;
    const departmentId = req.user?.departmentId;

    if (db.isPostgresAvailable()) {
      const conditions = ['c.latitude IS NOT NULL', 'c.longitude IS NOT NULL'];
      const params = [];

      // Spatial viewport boundary bounding
      if (hasValidBounds) {
        params.push(south, north);
        conditions.push(`c.latitude BETWEEN $${params.length - 1} AND $${params.length}`);
        params.push(west, east);
        conditions.push(`c.longitude BETWEEN $${params.length - 1} AND $${params.length}`);
      }

      // Role isolation: Citizens only see their own complaints, Officers see assigned/department
      if (userRole === 'CITIZEN') {
        params.push(userId);
        conditions.push(`c.user_id = $${params.length}`);
      } else if (userRole === 'OFFICER') {
        if (departmentId) {
          params.push(userId);
          params.push(departmentId);
          conditions.push(`(c.assigned_officer_id = $${params.length - 1} OR c.department_id = $${params.length})`);
        } else {
          params.push(userId);
          conditions.push(`c.assigned_officer_id = $${params.length}`);
        }
      }

      if (safeStatus) {
        params.push(safeStatus);
        conditions.push(`c.status = $${params.length}`);
      }
      if (category_id) {
        const parsedCat = parseInt(category_id, 10);
        if (!Number.isNaN(parsedCat) && parsedCat > 0) {
          params.push(parsedCat);
          conditions.push(`c.category_id = $${params.length}`);
        }
      }
      if (safePriority) {
        params.push(safePriority);
        conditions.push(`c.priority = $${params.length}`);
      }
      if (ward_id) {
        const parsedWard = parseInt(ward_id, 10);
        if (!Number.isNaN(parsedWard) && parsedWard > 0) {
          params.push(parsedWard);
          conditions.push(`c.ward_id = $${params.length}`);
        }
      }

      params.push(safeLimit);
      const sql = `
        SELECT c.complaint_id, c.title, c.description, c.priority, c.status,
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
        LIMIT $${params.length};
      `;
      const result = await db.query(sql, params);
      return res.json({ success: true, count: result.rows.length, data: result.rows });
    } else {
      const mDb = db.getMemoryDb();
      let list = mDb.complaints.filter((c) => c.latitude && c.longitude);

      // Role isolation in memory fallback
      if (userRole === 'CITIZEN') {
        list = list.filter((c) => c.user_id === userId);
      } else if (userRole === 'OFFICER') {
        list = list.filter((c) => c.assigned_officer_id === userId || (departmentId && c.department_id === departmentId));
      }

      if (hasValidBounds) {
        list = list.filter((c) => {
          const lat = parseFloat(c.latitude);
          const lon = parseFloat(c.longitude);
          return lat >= south && lat <= north && lon >= west && lon <= east;
        });
      }

      if (safeStatus) list = list.filter((c) => c.status === safeStatus);
      if (category_id) list = list.filter((c) => c.category_id === parseInt(category_id, 10));
      if (safePriority) list = list.filter((c) => c.priority === safePriority);
      if (ward_id) list = list.filter((c) => c.ward_id === parseInt(ward_id, 10));

      const data = list.slice(0, safeLimit).map((c) => {
        const cat = mDb.categories.find((x) => x.category_id === c.category_id);
        const dept = mDb.departments.find((x) => x.department_id === c.department_id);
        const ward = mDb.wards.find((x) => x.ward_id === c.ward_id);
        return {
          complaint_id: c.complaint_id,
          title: c.title,
          description: c.description,
          priority: c.priority,
          status: c.status,
          latitude: c.latitude,
          longitude: c.longitude,
          location_text: c.location_text,
          created_at: c.created_at,
          category_name: cat ? cat.category_name : 'Unknown',
          category_group: cat ? cat.category_group : 'General',
          department_name: dept ? dept.department_name : 'Unassigned',
          ward_name: ward ? ward.ward_name : 'Unknown',
          zone: ward ? ward.zone : 'Unknown',
        };
      });

      return res.json({ success: true, count: data.length, data });
    }
  } catch (err) {
    console.error('Map complaints error:', err);
    res.status(500).json({ success: false, message: 'Error retrieving map complaints.' });
  }
};

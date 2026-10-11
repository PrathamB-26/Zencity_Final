const db = require('../config/db');

// Valid status transitions state machine
const VALID_TRANSITIONS = {
  SUBMITTED: ['ASSIGNED', 'REJECTED'],
  ASSIGNED: ['IN_PROGRESS', 'REJECTED'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
  REJECTED: [],
};

function calculateDueDate(priority, startDate = new Date()) {
  const slaHours = {
    CRITICAL: 24,
    HIGH: 48,
    MEDIUM: 96,
    LOW: 168,
  };
  const hours = slaHours[priority] || 96;
  return new Date(startDate.getTime() + hours * 3600 * 1000);
}

// ----------------------------------------------------------------------------
// CREATE COMPLAINT (Citizens)
// ----------------------------------------------------------------------------
exports.createComplaint = async (req, res) => {
  try {
    const userId = req.user.userId;
    const { title, description, category_id, ward_id, location_text, latitude, longitude, priority = 'MEDIUM' } = req.body;

    if (!title || !description || !category_id || !ward_id) {
      return res.status(422).json({
        success: false,
        message: 'Title, description, category, and ward are required.',
      });
    }

    const trimmedTitle = String(title).trim();
    if (trimmedTitle.length < 3 || trimmedTitle.length > 200) {
      return res.status(422).json({
        success: false,
        message: 'Title must be between 3 and 200 characters.',
      });
    }

    const trimmedDesc = String(description).trim();
    if (trimmedDesc.length < 5 || trimmedDesc.length > 2000) {
      return res.status(422).json({
        success: false,
        message: 'Description must be between 5 and 2000 characters.',
      });
    }

    const trimmedLocation = location_text ? String(location_text).trim().slice(0, 255) : null;

    const parsedCatId = parseInt(category_id, 10);
    const parsedWardId = parseInt(ward_id, 10);
    if (Number.isNaN(parsedCatId) || parsedCatId <= 0 || Number.isNaN(parsedWardId) || parsedWardId <= 0) {
      return res.status(422).json({
        success: false,
        message: 'category_id and ward_id must be valid positive integers.',
      });
    }

    const ALLOWED_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    const safePriority = (priority && ALLOWED_PRIORITIES.includes(String(priority).toUpperCase()))
      ? String(priority).toUpperCase()
      : 'MEDIUM';

    const lat = latitude !== undefined && latitude !== null && latitude !== '' ? parseFloat(latitude) : null;
    const lon = longitude !== undefined && longitude !== null && longitude !== '' ? parseFloat(longitude) : null;

    if (lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90)) {
      return res.status(422).json({ success: false, message: 'Latitude must be a valid number between -90 and 90.' });
    }
    if (lon !== null && (Number.isNaN(lon) || lon < -180 || lon > 180)) {
      return res.status(422).json({ success: false, message: 'Longitude must be a valid number between -180 and 180.' });
    }

    const imagePath = req.file ? `/uploads/${req.file.filename}` : null;
    const dueDate = calculateDueDate(safePriority);

    if (db.isPostgresAvailable()) {
      const client = await db.getClient();
      try {
        await client.query('BEGIN');

        // Look up default department for category
        const catRes = await client.query('SELECT default_department_id FROM categories WHERE category_id = $1', [parsedCatId]);
        const deptId = catRes.rows[0] ? catRes.rows[0].default_department_id : null;

        // Insert complaint
        const insertQuery = `
          INSERT INTO complaints (
            user_id, category_id, department_id, ward_id, title, description,
            image, location_text, latitude, longitude, priority, status, due_date
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'SUBMITTED', $12)
          RETURNING *;
        `;
        const compRes = await client.query(insertQuery, [
          userId, parsedCatId, deptId, parsedWardId, trimmedTitle, trimmedDesc,
          imagePath, trimmedLocation, lat, lon, safePriority, dueDate
        ]);
        const complaint = compRes.rows[0];

        // Insert initial lifecycle record
        await client.query(
          `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks)
           VALUES ($1, NULL, 'SUBMITTED', $2, 'Complaint registered by citizen.')`,
          [complaint.complaint_id, userId]
        );

        // Insert notification
        await client.query(
          `INSERT INTO notifications (user_id, complaint_id, type, message)
           VALUES ($1, $2, 'COMPLAINT_SUBMITTED', $3)`,
          [userId, complaint.complaint_id, `Your complaint #${complaint.complaint_id} '${trimmedTitle}' has been successfully submitted.`]
        );

        await client.query('COMMIT');
        return res.status(201).json({ success: true, complaint });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } else {
      // Memory fallback
      const mDb = db.getMemoryDb();
      const cat = mDb.categories.find((c) => c.category_id === parsedCatId);
      const newComplaint = {
        complaint_id: mDb.complaints.length + 1,
        user_id: userId,
        category_id: parsedCatId,
        department_id: cat ? cat.default_department_id : null,
        ward_id: parsedWardId,
        assigned_officer_id: null,
        title: trimmedTitle,
        description: trimmedDesc,
        image: imagePath,
        location_text: trimmedLocation || '',
        latitude: lat || 18.5204,
        longitude: lon || 73.8567,
        priority: safePriority,
        status: 'SUBMITTED',
        due_date: dueDate.toISOString(),
        created_at: new Date().toISOString(),
        resolved_at: null,
      };
      mDb.complaints.unshift(newComplaint);

      mDb.history.push({
        history_id: mDb.history.length + 1,
        complaint_id: newComplaint.complaint_id,
        old_status: null,
        new_status: 'SUBMITTED',
        changed_by: userId,
        changed_at: new Date().toISOString(),
        remarks: 'Complaint registered by citizen.',
      });

      mDb.notifications.unshift({
        notification_id: mDb.notifications.length + 1,
        user_id: userId,
        complaint_id: newComplaint.complaint_id,
        type: 'COMPLAINT_SUBMITTED',
        message: `Your complaint #${newComplaint.complaint_id} '${title}' has been registered.`,
        is_read: false,
        created_at: new Date().toISOString(),
      });

      return res.status(201).json({ success: true, complaint: newComplaint });
    }
  } catch (error) {
    console.error('Create complaint error:', error);
    res.status(500).json({ success: false, message: 'Server error saving complaint.' });
  }
};

// ----------------------------------------------------------------------------
// LIST COMPLAINTS (Role-aware, Filter, Search, Pagination)
// ----------------------------------------------------------------------------
exports.listComplaints = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 15,
      status,
      category_id,
      department_id,
      ward_id,
      priority,
      search,
      sort_by = 'created_at',
      sort_order = 'DESC',
    } = req.query;

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 15));
    const offset = (safePage - 1) * safeLimit;
    const userRole = req.user.role;
    const userId = req.user.userId;

    if (db.isPostgresAvailable()) {
      let conditions = [];
      let params = [];

      // Role isolation
      if (userRole === 'CITIZEN') {
        params.push(userId);
        conditions.push(`c.user_id = $${params.length}`);
      } else if (userRole === 'OFFICER') {
        params.push(userId);
        conditions.push(`c.assigned_officer_id = $${params.length}`);
      }

      if (status) {
        params.push(status);
        conditions.push(`c.status = $${params.length}`);
      }
      if (category_id) {
        const parsedCat = parseInt(category_id, 10);
        if (!Number.isNaN(parsedCat) && parsedCat > 0) {
          params.push(parsedCat);
          conditions.push(`c.category_id = $${params.length}`);
        }
      }
      if (department_id) {
        const parsedDept = parseInt(department_id, 10);
        if (!Number.isNaN(parsedDept) && parsedDept > 0) {
          params.push(parsedDept);
          conditions.push(`c.department_id = $${params.length}`);
        }
      }
      if (ward_id) {
        const parsedWard = parseInt(ward_id, 10);
        if (!Number.isNaN(parsedWard) && parsedWard > 0) {
          params.push(parsedWard);
          conditions.push(`c.ward_id = $${params.length}`);
        }
      }
      if (priority) {
        params.push(priority);
        conditions.push(`c.priority = $${params.length}`);
      }
      if (search) {
        const trimmedSearch = String(search).trim();
        const numericMatch = trimmedSearch.replace(/^#/, '');
        const isNumeric = /^\d+$/.test(numericMatch);
        if (isNumeric) {
          params.push(parseInt(numericMatch, 10));
          const idParam = `$${params.length}`;
          params.push(`%${trimmedSearch}%`);
          const textParam = `$${params.length}`;
          conditions.push(`(c.complaint_id = ${idParam} OR c.title ILIKE ${textParam} OR c.description ILIKE ${textParam} OR c.location_text ILIKE ${textParam})`);
        } else {
          params.push(`%${trimmedSearch}%`);
          conditions.push(`(c.title ILIKE $${params.length} OR c.description ILIKE $${params.length} OR c.location_text ILIKE $${params.length})`);
        }
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const allowedSortCols = ['created_at', 'priority', 'status', 'due_date'];
      const cleanSort = allowedSortCols.includes(sort_by) ? `c.${sort_by}` : 'c.created_at';
      const cleanOrder = sort_order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

      const countSql = `SELECT COUNT(*) FROM complaints c ${whereClause}`;
      const countRes = await db.query(countSql, params);
      const total = parseInt(countRes.rows[0].count, 10);

      const listSql = `
        SELECT c.*,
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
        ${whereClause}
        ORDER BY ${cleanSort} ${cleanOrder}
        LIMIT $${params.length + 1} OFFSET $${params.length + 2};
      `;
      const listParams = [...params, safeLimit, offset];
      const listRes = await db.query(listSql, listParams);

      return res.json({
        success: true,
        data: listRes.rows,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          totalPages: Math.ceil(total / safeLimit),
        },
      });
    } else {
      // Memory fallback
      const mDb = db.getMemoryDb();
      let list = mDb.complaints.slice();

      if (userRole === 'CITIZEN') {
        list = list.filter((c) => c.user_id === userId);
      } else if (userRole === 'OFFICER') {
        list = list.filter((c) => c.assigned_officer_id === userId);
      }

      if (status) list = list.filter((c) => c.status === status);
      if (category_id) list = list.filter((c) => c.category_id === parseInt(category_id, 10));
      if (department_id) list = list.filter((c) => c.department_id === parseInt(department_id, 10));
      if (ward_id) list = list.filter((c) => c.ward_id === parseInt(ward_id, 10));
      if (priority) list = list.filter((c) => c.priority === priority);
      if (search) {
        const s = String(search).trim().toLowerCase();
        const cleanNum = s.replace(/^#/, '');
        list = list.filter((c) =>
          (c.complaint_id && String(c.complaint_id) === cleanNum) ||
          (c.title && c.title.toLowerCase().includes(s)) ||
          (c.description && c.description.toLowerCase().includes(s)) ||
          (c.location_text && c.location_text.toLowerCase().includes(s))
        );
      }

      // Sort
      list.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      const total = list.length;
      const paged = list.slice(offset, offset + safeLimit).map((c) => {
        const cat = mDb.categories.find((x) => x.category_id === c.category_id);
        const dept = mDb.departments.find((x) => x.department_id === c.department_id);
        const ward = mDb.wards.find((x) => x.ward_id === c.ward_id);
        const citizen = mDb.users.find((x) => x.user_id === c.user_id);
        const officer = mDb.users.find((x) => x.user_id === c.assigned_officer_id);
        const fb = mDb.feedback.find((x) => x.complaint_id === c.complaint_id);

        return {
          ...c,
          category_name: cat ? cat.category_name : 'Unknown',
          category_group: cat ? cat.category_group : 'General',
          department_name: dept ? dept.department_name : 'Unassigned',
          ward_name: ward ? ward.ward_name : 'Unknown',
          zone: ward ? ward.zone : 'Unknown',
          citizen_name: citizen ? citizen.name : 'Citizen',
          officer_name: officer ? officer.name : null,
          citizen_rating: fb ? fb.rating : null,
        };
      });

      return res.json({
        success: true,
        data: paged,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          totalPages: Math.ceil(total / safeLimit),
        },
      });
    }
  } catch (error) {
    console.error('List complaints error:', error);
    res.status(500).json({ success: false, message: 'Error retrieving complaints.' });
  }
};

// ----------------------------------------------------------------------------
// GET COMPLAINT BY ID (With History and Feedback)
// ----------------------------------------------------------------------------
exports.getComplaintById = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID. Must be a positive integer.' });
    }
    const userId = req.user.userId;
    const role = req.user.role;

    if (db.isPostgresAvailable()) {
      const sql = `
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
        WHERE c.complaint_id = $1;
      `;
      const result = await db.query(sql, [id]);
      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Complaint not found.' });
      }

      const complaint = result.rows[0];

      // Access authorization
      if (role === 'CITIZEN' && complaint.user_id !== userId) {
        return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own complaints.' });
      }
      if (role === 'OFFICER' && complaint.assigned_officer_id !== userId && complaint.department_id !== req.user.departmentId) {
        return res.status(403).json({ success: false, message: 'Forbidden: You can only view complaints assigned to you.' });
      }

      // Fetch status history timeline
      const histSql = `
        SELECT h.*, u.name AS changer_name, u.role AS changer_role
        FROM complaint_status_history h
        LEFT JOIN users u ON h.changed_by = u.user_id
        WHERE h.complaint_id = $1
        ORDER BY h.changed_at ASC;
      `;
      const histResult = await db.query(histSql, [id]);
      complaint.history = histResult.rows;

      return res.json({ success: true, complaint });
    } else {
      // Memory fallback
      const mDb = db.getMemoryDb();
      const c = mDb.complaints.find((x) => x.complaint_id === id);
      if (!c) return res.status(404).json({ success: false, message: 'Complaint not found.' });

      if (role === 'CITIZEN' && c.user_id !== userId) {
        return res.status(403).json({ success: false, message: 'Forbidden: You can only view your own complaints.' });
      }
      if (role === 'OFFICER' && c.assigned_officer_id !== userId && c.department_id !== req.user.departmentId) {
        return res.status(403).json({ success: false, message: 'Forbidden: You can only view complaints assigned to you.' });
      }

      const cat = mDb.categories.find((x) => x.category_id === c.category_id);
      const dept = mDb.departments.find((x) => x.department_id === c.department_id);
      const ward = mDb.wards.find((x) => x.ward_id === c.ward_id);
      const citizen = mDb.users.find((x) => x.user_id === c.user_id);
      const officer = mDb.users.find((x) => x.user_id === c.assigned_officer_id);
      const fb = mDb.feedback.find((x) => x.complaint_id === c.complaint_id);

      const history = mDb.history
        .filter((h) => h.complaint_id === id)
        .map((h) => {
          const u = mDb.users.find((x) => x.user_id === h.changed_by);
          return { ...h, changer_name: u ? u.name : 'System', changer_role: u ? u.role : 'SYSTEM' };
        });

      return res.json({
        success: true,
        complaint: {
          ...c,
          category_name: cat ? cat.category_name : 'Unknown',
          category_group: cat ? cat.category_group : 'General',
          department_name: dept ? dept.department_name : 'Unassigned',
          ward_name: ward ? ward.ward_name : 'Unknown',
          zone: ward ? ward.zone : 'Unknown',
          citizen_name: citizen ? citizen.name : 'Citizen',
          officer_name: officer ? officer.name : null,
          feedback_rating: fb ? fb.rating : null,
          feedback_comment: fb ? fb.comment : null,
          history,
        },
      });
    }
  } catch (error) {
    console.error('Get complaint error:', error);
    res.status(500).json({ success: false, message: 'Error retrieving complaint details.' });
  }
};

// ----------------------------------------------------------------------------
// UPDATE COMPLAINT STATUS (Transactions & State Machine Enforcement)
// ----------------------------------------------------------------------------
exports.updateStatus = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID. Must be a positive integer.' });
    }
    const { status: newStatus, remarks } = req.body;
    const userId = req.user.userId;
    const role = req.user.role;

    if (!newStatus) {
      return res.status(422).json({ success: false, message: 'Target status is required.' });
    }

    const ALL_STATUSES = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED'];
    if (!ALL_STATUSES.includes(newStatus)) {
      return res.status(422).json({ success: false, message: `Invalid status '${newStatus}'. Allowed: ${ALL_STATUSES.join(', ')}` });
    }

    const safeRemarks = remarks ? String(remarks).trim().slice(0, 500) : null;

    if (db.isPostgresAvailable()) {
      const client = await db.getClient();
      try {
        await client.query('BEGIN');

        const currentRes = await client.query('SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [id]);
        if (currentRes.rows.length === 0) {
          await client.query('ROLLBACK');
          return res.status(404).json({ success: false, message: 'Complaint not found.' });
        }
        const current = currentRes.rows[0];

        // Authorization check
        if (role === 'OFFICER' && current.assigned_officer_id !== userId) {
          await client.query('ROLLBACK');
          return res.status(403).json({ success: false, message: 'You can only update complaints assigned to you.' });
        }

        // State machine validation
        const allowed = VALID_TRANSITIONS[current.status] || [];
        if (!allowed.includes(newStatus) && role !== 'ADMIN') {
          await client.query('ROLLBACK');
          return res.status(400).json({
            success: false,
            message: `Invalid status transition from ${current.status} to ${newStatus}. Allowed: ${allowed.join(', ')}`,
          });
        }

        const resolvedAt = (newStatus === 'RESOLVED' && !current.resolved_at) ? new Date() : current.resolved_at;

        // Update complaint
        await client.query(
          `UPDATE complaints SET status = $1, resolved_at = $2 WHERE complaint_id = $3`,
          [newStatus, resolvedAt, id]
        );

        // Audit in complaint_status_history
        await client.query(
          `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, current.status, newStatus, userId, safeRemarks || `Status transitioned to ${newStatus}`]
        );

        // Send notification to citizen
        await client.query(
          `INSERT INTO notifications (user_id, complaint_id, type, message)
           VALUES ($1, $2, 'STATUS_UPDATE', $3)`,
          [current.user_id, id, `Your complaint #${id} status changed to ${newStatus}. Remarks: ${safeRemarks || 'None'}`]
        );

        await client.query('COMMIT');
        return res.json({ success: true, message: `Status updated to ${newStatus}.` });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } else {
      // Memory fallback
      const mDb = db.getMemoryDb();
      const c = mDb.complaints.find((x) => x.complaint_id === id);
      if (!c) return res.status(404).json({ success: false, message: 'Complaint not found.' });

      // Authorization check
      if (role === 'OFFICER' && c.assigned_officer_id !== userId) {
        return res.status(403).json({ success: false, message: 'You can only update complaints assigned to you.' });
      }

      // State machine validation
      const allowed = VALID_TRANSITIONS[c.status] || [];
      if (!allowed.includes(newStatus) && role !== 'ADMIN') {
        return res.status(400).json({
          success: false,
          message: `Invalid status transition from ${c.status} to ${newStatus}. Allowed: ${allowed.join(', ')}`,
        });
      }

      const oldStatus = c.status;
      c.status = newStatus;
      if (newStatus === 'RESOLVED' && !c.resolved_at) {
        c.resolved_at = new Date().toISOString();
      }

      mDb.history.push({
        history_id: mDb.history.length + 1,
        complaint_id: id,
        old_status: oldStatus,
        new_status: newStatus,
        changed_by: userId,
        changed_at: new Date().toISOString(),
        remarks: remarks || `Status changed to ${newStatus}`,
      });

      mDb.notifications.unshift({
        notification_id: mDb.notifications.length + 1,
        user_id: c.user_id,
        complaint_id: id,
        type: 'STATUS_UPDATE',
        message: `Complaint #${id} updated to ${newStatus}.`,
        is_read: false,
        created_at: new Date().toISOString(),
      });

      return res.json({ success: true, message: `Status updated to ${newStatus}.` });
    }
  } catch (error) {
    console.error('Update status error:', error);
    res.status(500).json({ success: false, message: 'Server error updating complaint status.' });
  }
};

// ----------------------------------------------------------------------------
// ASSIGN COMPLAINT (Department & Officer Assignment - Admin only)
// ----------------------------------------------------------------------------
exports.assignComplaint = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID. Must be a positive integer.' });
    }
    const { department_id, assigned_officer_id, remarks } = req.body;
    const adminId = req.user.userId;

    const deptId = department_id ? parseInt(department_id, 10) : null;
    const officerId = assigned_officer_id ? parseInt(assigned_officer_id, 10) : null;
    const safeRemarks = remarks ? String(remarks).trim().slice(0, 500) : null;

    if (!deptId && !officerId) {
      return res.status(422).json({ success: false, message: 'At least one of department_id or assigned_officer_id is required.' });
    }
    if (deptId && (Number.isNaN(deptId) || deptId <= 0)) {
      return res.status(422).json({ success: false, message: 'Invalid department_id.' });
    }
    if (officerId && (Number.isNaN(officerId) || officerId <= 0)) {
      return res.status(422).json({ success: false, message: 'Invalid assigned_officer_id.' });
    }

    if (db.isPostgresAvailable()) {
      const client = await db.getClient();
      try {
        await client.query('BEGIN');

        const currentRes = await client.query('SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [id]);
        if (currentRes.rows.length === 0) {
          await client.query('ROLLBACK');
          return res.status(404).json({ success: false, message: 'Complaint not found.' });
        }
        const current = currentRes.rows[0];

        await client.query(
          `UPDATE complaints SET department_id = $1, assigned_officer_id = $2, status = 'ASSIGNED' WHERE complaint_id = $3`,
          [deptId, officerId, id]
        );

        await client.query(
          `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks)
           VALUES ($1, $2, 'ASSIGNED', $3, $4)`,
          [id, current.status, adminId, safeRemarks || 'Assigned to municipal department and handling officer.']
        );

        // Notify citizen
        await client.query(
          `INSERT INTO notifications (user_id, complaint_id, type, message)
           VALUES ($1, $2, 'COMPLAINT_ASSIGNED', $3)`,
          [current.user_id, id, `Your complaint #${id} has been assigned for resolution.`]
        );

        // Notify officer if assigned
        if (officerId) {
          await client.query(
            `INSERT INTO notifications (user_id, complaint_id, type, message)
             VALUES ($1, $2, 'OFFICER_ASSIGNED', $3)`,
            [officerId, id, `New case #${id} assigned to you: '${current.title}'`]
          );
        }

        await client.query('COMMIT');
        return res.json({ success: true, message: 'Complaint assigned successfully.' });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } else {
      // Memory fallback
      const mDb = db.getMemoryDb();
      const c = mDb.complaints.find((x) => x.complaint_id === id);
      if (!c) return res.status(404).json({ success: false, message: 'Complaint not found.' });

      const oldStatus = c.status;
      c.department_id = deptId;
      c.assigned_officer_id = officerId;
      c.status = 'ASSIGNED';

      mDb.history.push({
        history_id: mDb.history.length + 1,
        complaint_id: id,
        old_status: oldStatus,
        new_status: 'ASSIGNED',
        changed_by: adminId,
        changed_at: new Date().toISOString(),
        remarks: remarks || 'Assigned to department and officer.',
      });

      // Notify citizen in memory
      mDb.notifications.unshift({
        notification_id: mDb.notifications.length + 1,
        user_id: c.user_id,
        complaint_id: id,
        type: 'COMPLAINT_ASSIGNED',
        message: `Your complaint #${id} has been assigned for resolution.`,
        is_read: false,
        created_at: new Date().toISOString(),
      });

      // Notify officer in memory
      if (officerId) {
        mDb.notifications.unshift({
          notification_id: mDb.notifications.length + 1,
          user_id: officerId,
          complaint_id: id,
          type: 'OFFICER_ASSIGNED',
          message: `New case #${id} assigned to you: '${c.title}'`,
          is_read: false,
          created_at: new Date().toISOString(),
        });
      }

      return res.json({ success: true, message: 'Complaint assigned successfully.' });
    }
  } catch (error) {
    console.error('Assign complaint error:', error);
    res.status(500).json({ success: false, message: 'Server error assigning complaint.' });
  }
};

// ----------------------------------------------------------------------------
// DISPUTE COMPLAINT (Citizens - Reopen resolved/closed ticket)
// ----------------------------------------------------------------------------
exports.disputeComplaint = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID. Must be a positive integer.' });
    }

    const { dispute_reason } = req.body;
    const userId = req.user.userId;
    const role = req.user.role;

    if (role !== 'CITIZEN') {
      return res.status(403).json({ success: false, message: 'Only citizens can dispute complaints.' });
    }

    if (!dispute_reason) {
      return res.status(422).json({ success: false, message: 'Dispute reason is required.' });
    }

    const trimmedReason = String(dispute_reason).trim();
    if (trimmedReason.length < 10 || trimmedReason.length > 500) {
      return res.status(422).json({
        success: false,
        message: 'Dispute reason must be between 10 and 500 characters.',
      });
    }

    if (db.isPostgresAvailable()) {
      const client = await db.getClient();
      try {
        await client.query('BEGIN');

        const compRes = await client.query('SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [id]);
        if (compRes.rows.length === 0) {
          await client.query('ROLLBACK');
          return res.status(404).json({ success: false, message: 'Complaint not found.' });
        }
        const complaint = compRes.rows[0];

        // Citizen IDOR check
        if (complaint.user_id !== userId) {
          await client.query('ROLLBACK');
          return res.status(403).json({ success: false, message: 'You can only dispute your own complaints.' });
        }

        // Status requirement: must be RESOLVED or CLOSED
        if (complaint.status !== 'RESOLVED' && complaint.status !== 'CLOSED') {
          await client.query('ROLLBACK');
          return res.status(400).json({
            success: false,
            message: `Only resolved or closed complaints can be disputed. Current status: ${complaint.status}.`,
          });
        }

        // Check for prior dispute in complaint_status_history
        const priorDisputeRes = await client.query(
          `SELECT 1 FROM complaint_status_history 
           WHERE complaint_id = $1 AND remarks LIKE 'Citizen dispute:%' 
           LIMIT 1`,
          [id]
        );
        if (priorDisputeRes.rows.length > 0) {
          await client.query('ROLLBACK');
          return res.status(400).json({
            success: false,
            message: 'This complaint has already been disputed and cannot be disputed again.',
          });
        }

        const oldStatus = complaint.status;
        const newStatus = 'IN_PROGRESS';

        // Update complaint status to IN_PROGRESS and clear resolved_at
        await client.query(
          `UPDATE complaints SET status = $1, resolved_at = NULL WHERE complaint_id = $2`,
          [newStatus, id]
        );

        // Record in status history
        await client.query(
          `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks)
           VALUES ($1, $2, $3, $4, $5)`,
          [id, oldStatus, newStatus, userId, `Citizen dispute: ${trimmedReason}`]
        );

        // Notify assigned officer if one exists
        if (complaint.assigned_officer_id) {
          await client.query(
            `INSERT INTO notifications (user_id, complaint_id, type, message)
             VALUES ($1, $2, 'COMPLAINT_DISPUTED', $3)`,
            [
              complaint.assigned_officer_id,
              id,
              `Complaint #${id} resolution was disputed by citizen: '${trimmedReason}'. Ticket reopened to IN_PROGRESS.`,
            ]
          );
        }

        // Notify admin(s)
        const adminRes = await client.query(`SELECT user_id FROM users WHERE role = 'ADMIN' AND is_active = true`);
        for (const admin of adminRes.rows) {
          await client.query(
            `INSERT INTO notifications (user_id, complaint_id, type, message)
             VALUES ($1, $2, 'COMPLAINT_DISPUTED', $3)`,
            [
              admin.user_id,
              id,
              `Citizen dispute filed on complaint #${id}: '${trimmedReason}'. Reopened to IN_PROGRESS.`,
            ]
          );
        }

        await client.query('COMMIT');
        return res.json({
          success: true,
          message: 'Complaint resolution disputed successfully. Ticket has been reopened for review.',
        });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } else {
      // In-memory fallback
      const mDb = db.getMemoryDb();
      const complaint = mDb.complaints.find((c) => c.complaint_id === id);
      if (!complaint) {
        return res.status(404).json({ success: false, message: 'Complaint not found.' });
      }

      if (complaint.user_id !== userId) {
        return res.status(403).json({ success: false, message: 'You can only dispute your own complaints.' });
      }

      if (complaint.status !== 'RESOLVED' && complaint.status !== 'CLOSED') {
        return res.status(400).json({
          success: false,
          message: `Only resolved or closed complaints can be disputed. Current status: ${complaint.status}.`,
        });
      }

      const hasPriorDispute = mDb.history.some(
        (h) => h.complaint_id === id && h.remarks && h.remarks.startsWith('Citizen dispute:')
      );
      if (hasPriorDispute) {
        return res.status(400).json({
          success: false,
          message: 'This complaint has already been disputed and cannot be disputed again.',
        });
      }

      const oldStatus = complaint.status;
      complaint.status = 'IN_PROGRESS';
      complaint.resolved_at = null;

      mDb.history.push({
        history_id: mDb.history.length + 1,
        complaint_id: id,
        old_status: oldStatus,
        new_status: 'IN_PROGRESS',
        changed_by: userId,
        changed_at: new Date().toISOString(),
        remarks: `Citizen dispute: ${trimmedReason}`,
      });

      if (complaint.assigned_officer_id) {
        mDb.notifications.unshift({
          notification_id: mDb.notifications.length + 1,
          user_id: complaint.assigned_officer_id,
          complaint_id: id,
          type: 'COMPLAINT_DISPUTED',
          message: `Complaint #${id} resolution was disputed by citizen: '${trimmedReason}'. Ticket reopened to IN_PROGRESS.`,
          is_read: false,
          created_at: new Date().toISOString(),
        });
      }

      const admins = mDb.users.filter((u) => u.role === 'ADMIN' && u.is_active);
      for (const a of admins) {
        mDb.notifications.unshift({
          notification_id: mDb.notifications.length + 1,
          user_id: a.user_id,
          complaint_id: id,
          type: 'COMPLAINT_DISPUTED',
          message: `Citizen dispute filed on complaint #${id}: '${trimmedReason}'. Reopened to IN_PROGRESS.`,
          is_read: false,
          created_at: new Date().toISOString(),
        });
      }

      return res.json({
        success: true,
        message: 'Complaint resolution disputed successfully. Ticket has been reopened for review.',
      });
    }
  } catch (error) {
    console.error('Dispute complaint error:', error);
    res.status(500).json({ success: false, message: 'Server error processing complaint dispute.' });
  }
};

exports.VALID_TRANSITIONS = VALID_TRANSITIONS;
exports.calculateDueDate = calculateDueDate;


const db = require('../config/db');
const { sendStatusUpdateEmail } = require('../services/emailService');
const { generateTrackingCode, TRACKING_CODE_REGEX } = require('../utils/trackingCode');

// Valid status transitions state machine
const VALID_TRANSITIONS = {
  SUBMITTED: ['ASSIGNED', 'REJECTED', 'WITHDRAWN'],
  ASSIGNED: ['IN_PROGRESS', 'REJECTED', 'WITHDRAWN'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

// Extra transitions only an admin may make, each requiring remarks: reopening a
// finished case and reinstating a rejected one. Everything else follows VALID_TRANSITIONS.
const ADMIN_OVERRIDE_TRANSITIONS = {
  RESOLVED: ['IN_PROGRESS'],
  CLOSED: ['IN_PROGRESS'],
  REJECTED: ['SUBMITTED'],
};

// Complaints can only be (re)assigned while still open for dispatch.
const ASSIGNABLE_STATUSES = ['SUBMITTED', 'ASSIGNED'];

// Validates a status change. Returns null when allowed, or { status, message } to reject.
function checkStatusTransition(current, newStatus, role, remarks) {
  const allowed = VALID_TRANSITIONS[current.status] || [];
  if (!allowed.includes(newStatus)) {
    const override = role === 'ADMIN' && (ADMIN_OVERRIDE_TRANSITIONS[current.status] || []).includes(newStatus);
    if (!override) {
      const adminExtra = role === 'ADMIN' ? (ADMIN_OVERRIDE_TRANSITIONS[current.status] || []) : [];
      const options = [...allowed, ...adminExtra];
      return {
        status: 400,
        message: `Invalid status transition from ${current.status} to ${newStatus}. Allowed: ${options.join(', ') || 'none'}`,
      };
    }
    if (!remarks) {
      return { status: 422, message: `Remarks are required to move a ${current.status} complaint back to ${newStatus}.` };
    }
  }
  // ASSIGNED always means an officer has the case; use the assign endpoint to pick one.
  if (newStatus === 'ASSIGNED' && !current.assigned_officer_id) {
    return { status: 409, message: 'Assign an officer through the assignment endpoint before marking a complaint ASSIGNED.' };
  }
  return null;
}

// resolved_at is set when a case is first resolved, kept when it is closed, and cleared when it reopens.
function nextResolvedAt(current, newStatus) {
  if (newStatus === 'RESOLVED') return current.resolved_at || new Date();
  if (newStatus === 'CLOSED') return current.resolved_at || null;
  return null;
}

// Remove an uploaded file when the request is rejected after multer already stored it.
function discardUpload(req) {
  if (req && req.file && req.file.path) {
    require('fs').unlink(req.file.path, () => {});
  }
}

// Officers may open department complaints they are not assigned to, but only the
// assigned officer (and admins) should see the citizen's contact details.
function maskCitizenContact(complaint, user) {
  if (user.role === 'OFFICER' && complaint.assigned_officer_id !== user.userId) {
    complaint.citizen_email = null;
    complaint.citizen_phone = null;
  }
  return complaint;
}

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
    // CRITICAL carries a 24-hour SLA, so only municipal staff may set it (via assignment).
    if (safePriority === 'CRITICAL') {
      discardUpload(req);
      return res.status(422).json({
        success: false,
        message: 'CRITICAL priority can only be set by municipal staff. Choose HIGH for urgent issues.',
      });
    }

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
        if (catRes.rows.length === 0) {
          await client.query('ROLLBACK');
          discardUpload(req);
          return res.status(400).json({ success: false, message: 'Unknown category_id.' });
        }
        const wardRes = await client.query('SELECT 1 FROM wards WHERE ward_id = $1', [parsedWardId]);
        if (wardRes.rows.length === 0) {
          await client.query('ROLLBACK');
          discardUpload(req);
          return res.status(400).json({ success: false, message: 'Unknown ward_id.' });
        }
        const deptId = catRes.rows[0].default_department_id;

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
      if (!cat) {
        discardUpload(req);
        return res.status(400).json({ success: false, message: 'Unknown category_id.' });
      }
      if (!mDb.wards.some((w) => w.ward_id === parsedWardId)) {
        discardUpload(req);
        return res.status(400).json({ success: false, message: 'Unknown ward_id.' });
      }
      const newComplaint = {
        complaint_id: mDb.complaints.length + 1,
        tracking_code: generateTrackingCode(),
        user_id: userId,
        category_id: parsedCatId,
        department_id: cat ? cat.default_department_id : null,
        ward_id: parsedWardId,
        assigned_officer_id: null,
        title: trimmedTitle,
        description: trimmedDesc,
        image: imagePath,
        location_text: trimmedLocation || '',
        latitude: lat ?? null,
        longitude: lon ?? null,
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
      const conditions = [];
      const params = [];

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

      maskCitizenContact(complaint, req.user);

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
        complaint: maskCitizenContact({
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
        }, req.user),
      });
    }
  } catch (error) {
    console.error('Get complaint error:', error);
    res.status(500).json({ success: false, message: 'Error retrieving complaint details.' });
  }
};

// ----------------------------------------------------------------------------
// GET PUBLIC COMPLAINT DOCKET (No Auth Required, looked up by unguessable tracking code)
// ----------------------------------------------------------------------------
// Only status-level information is public. Description, photo, exact location, officer
// identity and history remarks can identify the reporter, so they stay behind auth.
exports.getPublicDocket = async (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    if (!TRACKING_CODE_REGEX.test(code)) {
      return res.status(400).json({ success: false, message: 'Invalid tracking code. Use the 12-character code you received when filing.' });
    }

    if (db.isPostgresAvailable()) {
      const sql = `
        SELECT c.complaint_id, c.tracking_code, c.title, c.priority, c.status, c.due_date,
               c.created_at, c.resolved_at,
               cat.category_name, cat.category_group,
               d.department_name,
               w.ward_name, w.zone
        FROM complaints c
        JOIN categories cat ON c.category_id = cat.category_id
        LEFT JOIN departments d ON c.department_id = d.department_id
        JOIN wards w ON c.ward_id = w.ward_id
        WHERE c.tracking_code = $1;
      `;
      const result = await db.query(sql, [code]);
      if (result.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'No complaint matches this tracking code.' });
      }

      const complaint = result.rows[0];
      complaint.is_public_view = true;

      const histSql = `
        SELECT h.old_status, h.new_status, h.changed_at, u.role AS changer_role
        FROM complaint_status_history h
        LEFT JOIN users u ON h.changed_by = u.user_id
        WHERE h.complaint_id = $1
        ORDER BY h.changed_at ASC;
      `;
      const histResult = await db.query(histSql, [complaint.complaint_id]);
      complaint.history = histResult.rows;

      return res.json({ success: true, complaint });
    } else {
      // Memory fallback
      const mDb = db.getMemoryDb();
      const c = mDb.complaints.find((x) => x.tracking_code === code);
      if (!c) return res.status(404).json({ success: false, message: 'No complaint matches this tracking code.' });

      const cat = mDb.categories.find((x) => x.category_id === c.category_id);
      const dept = mDb.departments.find((x) => x.department_id === c.department_id);
      const ward = mDb.wards.find((x) => x.ward_id === c.ward_id);

      const history = mDb.history
        .filter((h) => h.complaint_id === c.complaint_id)
        .map((h) => {
          const u = mDb.users.find((x) => x.user_id === h.changed_by);
          return {
            old_status: h.old_status,
            new_status: h.new_status,
            changed_at: h.changed_at,
            changer_role: u ? u.role : 'SYSTEM',
          };
        });

      return res.json({
        success: true,
        complaint: {
          complaint_id: c.complaint_id,
          tracking_code: c.tracking_code,
          title: c.title,
          priority: c.priority,
          status: c.status,
          due_date: c.due_date,
          created_at: c.created_at,
          resolved_at: c.resolved_at,
          category_name: cat ? cat.category_name : 'Unknown',
          category_group: cat ? cat.category_group : 'General',
          department_name: dept ? dept.department_name : 'Unassigned',
          ward_name: ward ? ward.ward_name : 'Unknown',
          zone: ward ? ward.zone : 'Unknown',
          is_public_view: true,
          history,
        },
      });
    }
  } catch (error) {
    console.error('Get public complaint error:', error);
    res.status(500).json({ success: false, message: 'Error retrieving public complaint docket.' });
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

        // State machine validation (admins get a small, explicit set of overrides)
        const rejection = checkStatusTransition(current, newStatus, role, safeRemarks);
        if (rejection) {
          await client.query('ROLLBACK');
          return res.status(rejection.status).json({ success: false, message: rejection.message });
        }

        const resolvedAt = nextResolvedAt(current, newStatus);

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

        // Send email notification — fire-and-forget, non-blocking
        const citizenRes = await db.query(
          'SELECT email, name FROM users WHERE user_id = $1',
          [current.user_id]
        ).catch(() => null);
        if (citizenRes?.rows?.[0]) {
          sendStatusUpdateEmail({
            toEmail: citizenRes.rows[0].email,
            toName: citizenRes.rows[0].name,
            complaintId: id,
            complaintTitle: current.title,
            oldStatus: current.status,
            newStatus,
            remarks: safeRemarks,
          }).catch((err) => console.warn('[Email] Status update email failed:', err.message));
        }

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

      // State machine validation (admins get a small, explicit set of overrides)
      const rejection = checkStatusTransition(c, newStatus, role, safeRemarks);
      if (rejection) {
        return res.status(rejection.status).json({ success: false, message: rejection.message });
      }

      const oldStatus = c.status;
      const resolvedAt = nextResolvedAt(c, newStatus);
      c.status = newStatus;
      c.resolved_at = resolvedAt instanceof Date ? resolvedAt.toISOString() : resolvedAt;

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

      const citizen = mDb.users ? mDb.users.find((u) => u.user_id === c.user_id) : null;
      if (citizen) {
        sendStatusUpdateEmail({
          toEmail: citizen.email,
          toName: citizen.name,
          complaintId: id,
          complaintTitle: c.title,
          oldStatus: oldStatus,
          newStatus: newStatus,
          remarks: safeRemarks,
        }).catch((err) => console.warn('[Email] Status update email failed:', err.message));
      }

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
    const { department_id, assigned_officer_id, remarks, priority } = req.body;
    const adminId = req.user.userId;

    const newPriority = priority ? String(priority).toUpperCase() : null;
    if (newPriority && !['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(newPriority)) {
      return res.status(422).json({ success: false, message: 'priority must be one of LOW, MEDIUM, HIGH, CRITICAL.' });
    }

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

        if (!ASSIGNABLE_STATUSES.includes(current.status)) {
          await client.query('ROLLBACK');
          return res.status(409).json({
            success: false,
            message: `Cannot assign a complaint in ${current.status} status. Only SUBMITTED or ASSIGNED complaints can be assigned.`,
          });
        }

        let officerDeptId = null;
        if (officerId) {
          const offRes = await client.query(
            'SELECT role, is_active, department_id FROM users WHERE user_id = $1',
            [officerId]
          );
          const off = offRes.rows[0];
          if (!off || off.role !== 'OFFICER' || !off.is_active) {
            await client.query('ROLLBACK');
            return res.status(422).json({ success: false, message: 'assigned_officer_id must be an active OFFICER account.' });
          }
          officerDeptId = off.department_id;
        }
        if (deptId) {
          const deptRes = await client.query('SELECT 1 FROM departments WHERE department_id = $1', [deptId]);
          if (deptRes.rows.length === 0) {
            await client.query('ROLLBACK');
            return res.status(422).json({ success: false, message: 'Unknown department_id.' });
          }
        }
        if (officerId && deptId && officerDeptId && officerDeptId !== deptId) {
          await client.query('ROLLBACK');
          return res.status(422).json({ success: false, message: 'The selected officer does not belong to the selected department.' });
        }
        // Assigning only an officer must not wipe the complaint's department.
        const finalDeptId = deptId || officerDeptId || current.department_id;

        // Department-only routing keeps the current officer only if they work in that department.
        // Without an officer the complaint stays SUBMITTED: ASSIGNED always means an officer has it.
        let finalOfficerId = officerId;
        if (!officerId && current.assigned_officer_id) {
          const curOffRes = await client.query('SELECT department_id FROM users WHERE user_id = $1', [current.assigned_officer_id]);
          if (curOffRes.rows[0] && curOffRes.rows[0].department_id === finalDeptId) {
            finalOfficerId = current.assigned_officer_id;
          }
        }
        const finalStatus = finalOfficerId ? 'ASSIGNED' : 'SUBMITTED';

        // Staff may re-prioritise on assignment; the SLA deadline restarts from the filing time.
        const priorityChanged = !!newPriority && newPriority !== current.priority;
        const newDue = priorityChanged ? calculateDueDate(newPriority, new Date(current.created_at)) : null;

        await client.query(
          `UPDATE complaints
              SET department_id = $1, assigned_officer_id = $2, status = $6,
                  priority = COALESCE($4, priority), due_date = COALESCE($5, due_date)
            WHERE complaint_id = $3`,
          [finalDeptId, finalOfficerId, id, priorityChanged ? newPriority : null, newDue, finalStatus]
        );

        await client.query(
          `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            id, current.status, finalStatus, adminId,
            safeRemarks || (finalOfficerId
              ? 'Assigned to municipal department and handling officer.'
              : 'Routed to the responsible department; awaiting officer assignment.'),
          ]
        );

        // Notify citizen
        await client.query(
          `INSERT INTO notifications (user_id, complaint_id, type, message)
           VALUES ($1, $2, 'COMPLAINT_ASSIGNED', $3)`,
          [
            current.user_id, id,
            finalOfficerId
              ? `Your complaint #${id} has been assigned for resolution.`
              : `Your complaint #${id} has been routed to the responsible department.`,
          ]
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

        // Notify citizen of assignment via email
        const citizenRes = await db.query(
          'SELECT email, name FROM users WHERE user_id = $1',
          [current.user_id]
        ).catch(() => null);
        if (citizenRes?.rows?.[0]) {
          sendStatusUpdateEmail({
            toEmail: citizenRes.rows[0].email,
            toName: citizenRes.rows[0].name,
            complaintId: id,
            complaintTitle: current.title,
            oldStatus: current.status,
            newStatus: finalStatus,
            remarks: safeRemarks || (finalOfficerId
              ? 'Assigned to municipal department and handling officer.'
              : 'Routed to the responsible department; awaiting officer assignment.'),
          }).catch((err) => console.warn('[Email] Assignment email failed:', err.message));
        }

        return res.json({
          success: true,
          status: finalStatus,
          message: finalOfficerId
            ? 'Complaint assigned successfully.'
            : 'Complaint routed to the department. Assign an officer to move it to ASSIGNED.',
        });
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

      if (!ASSIGNABLE_STATUSES.includes(c.status)) {
        return res.status(409).json({
          success: false,
          message: `Cannot assign a complaint in ${c.status} status. Only SUBMITTED or ASSIGNED complaints can be assigned.`,
        });
      }
      let memOfficerDeptId = null;
      if (officerId) {
        const off = (mDb.users || []).find((u) => u.user_id === officerId);
        if (!off || off.role !== 'OFFICER' || !off.is_active) {
          return res.status(422).json({ success: false, message: 'assigned_officer_id must be an active OFFICER account.' });
        }
        memOfficerDeptId = off.department_id;
      }
      if (deptId && !(mDb.departments || []).some((d) => d.department_id === deptId)) {
        return res.status(422).json({ success: false, message: 'Unknown department_id.' });
      }
      if (officerId && deptId && memOfficerDeptId && memOfficerDeptId !== deptId) {
        return res.status(422).json({ success: false, message: 'The selected officer does not belong to the selected department.' });
      }

      const oldStatus = c.status;
      const memFinalDeptId = deptId || memOfficerDeptId || c.department_id;
      let memFinalOfficerId = officerId;
      if (!officerId && c.assigned_officer_id) {
        const curOff = (mDb.users || []).find((u) => u.user_id === c.assigned_officer_id);
        if (curOff && curOff.department_id === memFinalDeptId) memFinalOfficerId = c.assigned_officer_id;
      }
      const memFinalStatus = memFinalOfficerId ? 'ASSIGNED' : 'SUBMITTED';

      c.department_id = memFinalDeptId;
      c.assigned_officer_id = memFinalOfficerId;
      c.status = memFinalStatus;
      if (newPriority && newPriority !== c.priority) {
        c.priority = newPriority;
        c.due_date = calculateDueDate(newPriority, new Date(c.created_at)).toISOString();
      }

      mDb.history.push({
        history_id: mDb.history.length + 1,
        complaint_id: id,
        old_status: oldStatus,
        new_status: memFinalStatus,
        changed_by: adminId,
        changed_at: new Date().toISOString(),
        remarks: remarks || (memFinalOfficerId
          ? 'Assigned to department and officer.'
          : 'Routed to the responsible department; awaiting officer assignment.'),
      });

      // Notify citizen in memory
      mDb.notifications.unshift({
        notification_id: mDb.notifications.length + 1,
        user_id: c.user_id,
        complaint_id: id,
        type: 'COMPLAINT_ASSIGNED',
        message: memFinalOfficerId
          ? `Your complaint #${id} has been assigned for resolution.`
          : `Your complaint #${id} has been routed to the responsible department.`,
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

      const citizen = mDb.users ? mDb.users.find((u) => u.user_id === c.user_id) : null;
      if (citizen) {
        sendStatusUpdateEmail({
          toEmail: citizen.email,
          toName: citizen.name,
          complaintId: id,
          complaintTitle: c.title,
          oldStatus: oldStatus,
          newStatus: memFinalStatus,
          remarks: remarks || 'Assigned to department and officer.',
        }).catch((err) => console.warn('[Email] Assignment email failed:', err.message));
      }

      return res.json({
        success: true,
        status: memFinalStatus,
        message: memFinalOfficerId
          ? 'Complaint assigned successfully.'
          : 'Complaint routed to the department. Assign an officer to move it to ASSIGNED.',
      });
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
        if (adminRes.rows.length > 0) {
          const adminValues = adminRes.rows
            .map((_, i) => `($${i * 4 + 1}, $${i * 4 + 2}, 'COMPLAINT_DISPUTED', $${i * 4 + 3}, false, $${i * 4 + 4})`)
            .join(',');
          const adminParams = adminRes.rows.flatMap((admin) => [
            admin.user_id,
            id,
            `Citizen dispute filed on complaint #${id}: '${trimmedReason}'. Reopened to IN_PROGRESS.`,
            new Date(),
          ]);
          if (adminParams.length > 0) {
            await client.query(
              `INSERT INTO notifications (user_id, complaint_id, type, message, is_read, created_at) VALUES ${adminValues}`,
              adminParams
            );
          }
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

exports.updateComplaint = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }

    const userId = req.user.userId;
    const role = req.user.role;
    const { title, description, location_text } = req.body;

    // Citizens can only edit their own SUBMITTED complaints
    if (role !== 'CITIZEN' && role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Only citizens can edit complaints.' });
    }

    if (!title && !description && !location_text && !req.file) {
      return res.status(422).json({ success: false, message: 'At least one field (title, description, location_text, or image) must be provided.' });
    }

    if (db.isPostgresAvailable()) {
      const client = await db.getClient();
      try {
        await client.query('BEGIN');
        const curr = await client.query('SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [id]);
        if (curr.rows.length === 0) {
          await client.query('ROLLBACK');
          return res.status(404).json({ success: false, message: 'Complaint not found.' });
        }
        const complaint = curr.rows[0];

        if (role === 'CITIZEN' && complaint.user_id !== userId) {
          await client.query('ROLLBACK');
          return res.status(403).json({ success: false, message: 'You can only edit your own complaints.' });
        }
        if (complaint.status !== 'SUBMITTED' && role !== 'ADMIN') {
          await client.query('ROLLBACK');
          return res.status(400).json({ success: false, message: 'Only SUBMITTED complaints can be edited.' });
        }

        const newTitle = title ? String(title).trim().slice(0, 200) : complaint.title;
        const newDesc = description ? String(description).trim().slice(0, 2000) : complaint.description;
        const newLocation = location_text !== undefined ? String(location_text).trim().slice(0, 255) : complaint.location_text;
        const newImage = req.file ? `/uploads/${req.file.filename}` : complaint.image;

        const updated = await client.query(
          `UPDATE complaints SET title=$1, description=$2, location_text=$3, image=$4 WHERE complaint_id=$5 RETURNING *`,
          [newTitle, newDesc, newLocation, newImage, id]
        );
        await client.query('COMMIT');
        return res.json({ success: true, complaint: updated.rows[0] });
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
      if (role === 'CITIZEN' && c.user_id !== userId) return res.status(403).json({ success: false, message: 'You can only edit your own complaints.' });
      if (c.status !== 'SUBMITTED' && role !== 'ADMIN') return res.status(400).json({ success: false, message: 'Only SUBMITTED complaints can be edited.' });
      if (title) c.title = String(title).trim().slice(0, 200);
      if (description) c.description = String(description).trim().slice(0, 2000);
      if (location_text !== undefined) c.location_text = String(location_text).trim().slice(0, 255);
      if (req.file) c.image = `/uploads/${req.file.filename}`;
      return res.json({ success: true, complaint: c });
    }
  } catch (error) {
    console.error('Update complaint error:', error);
    res.status(500).json({ success: false, message: 'Server error updating complaint.' });
  }
};

exports.withdrawComplaint = async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (Number.isNaN(id) || id <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid complaint ID.' });
    }
    const userId = req.user.userId;

    if (req.user.role !== 'CITIZEN') {
      return res.status(403).json({ success: false, message: 'Only citizens can withdraw complaints.' });
    }

    if (db.isPostgresAvailable()) {
      const client = await db.getClient();
      try {
        await client.query('BEGIN');
        const curr = await client.query('SELECT * FROM complaints WHERE complaint_id = $1 FOR UPDATE', [id]);
        if (curr.rows.length === 0) { await client.query('ROLLBACK'); return res.status(404).json({ success: false, message: 'Complaint not found.' }); }
        const complaint = curr.rows[0];
        if (complaint.user_id !== userId) { await client.query('ROLLBACK'); return res.status(403).json({ success: false, message: 'You can only withdraw your own complaints.' }); }
        if (!['SUBMITTED', 'ASSIGNED'].includes(complaint.status)) { await client.query('ROLLBACK'); return res.status(400).json({ success: false, message: `Cannot withdraw a complaint in ${complaint.status} status.` }); }

        await client.query(`UPDATE complaints SET status = 'WITHDRAWN' WHERE complaint_id = $1`, [id]);
        await client.query(
          `INSERT INTO complaint_status_history (complaint_id, old_status, new_status, changed_by, remarks) VALUES ($1, $2, 'WITHDRAWN', $3, 'Complaint withdrawn by citizen.')`,
          [id, complaint.status, userId]
        );
        await client.query('COMMIT');
        return res.json({ success: true, message: 'Complaint withdrawn successfully.' });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    } else {
      const mDb = db.getMemoryDb();
      const c = mDb.complaints.find((x) => x.complaint_id === id);
      if (!c) return res.status(404).json({ success: false, message: 'Complaint not found.' });
      if (c.user_id !== userId) return res.status(403).json({ success: false, message: 'You can only withdraw your own complaints.' });
      if (!['SUBMITTED', 'ASSIGNED'].includes(c.status)) return res.status(400).json({ success: false, message: `Cannot withdraw in ${c.status} status.` });
      c.status = 'WITHDRAWN';
      return res.json({ success: true, message: 'Complaint withdrawn successfully.' });
    }
  } catch (error) {
    console.error('Withdraw complaint error:', error);
    res.status(500).json({ success: false, message: 'Server error withdrawing complaint.' });
  }
};

exports.VALID_TRANSITIONS = VALID_TRANSITIONS;
exports.ADMIN_OVERRIDE_TRANSITIONS = ADMIN_OVERRIDE_TRANSITIONS;
exports.checkStatusTransition = checkStatusTransition;
exports.nextResolvedAt = nextResolvedAt;
exports.calculateDueDate = calculateDueDate;



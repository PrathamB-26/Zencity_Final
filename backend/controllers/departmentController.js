const db = require('../config/db');

exports.listDepartments = async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=60');
    if (db.isPostgresAvailable()) {
      const result = await db.query(`
        SELECT d.*, 
               COUNT(c.complaint_id) AS total_complaints,
               COUNT(CASE WHEN c.status IN ('RESOLVED', 'CLOSED') THEN 1 END) AS resolved_count,
               COUNT(u.user_id) AS officer_count
        FROM departments d
        LEFT JOIN complaints c ON d.department_id = c.department_id
        LEFT JOIN users u ON d.department_id = u.department_id AND u.role = 'OFFICER'
        GROUP BY d.department_id
        ORDER BY d.department_id ASC;
      `);
      return res.json({ success: true, data: result.rows });
    } else {
      const mDb = db.getMemoryDb();
      const list = mDb.departments.map((d) => {
        const comps = mDb.complaints.filter((c) => c.department_id === d.department_id);
        const officers = mDb.users.filter((u) => u.department_id === d.department_id && u.role === 'OFFICER');
        return {
          ...d,
          total_complaints: comps.length,
          resolved_count: comps.filter((c) => ['RESOLVED', 'CLOSED'].includes(c.status)).length,
          officer_count: officers.length,
        };
      });
      return res.json({ success: true, data: list });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error retrieving departments.' });
  }
};

exports.createDepartment = async (req, res) => {
  try {
    const { department_name, description } = req.body;
    if (!department_name) {
      return res.status(422).json({ success: false, message: 'Department name is required.' });
    }

    const trimmedName = String(department_name).trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return res.status(422).json({
        success: false,
        message: 'Department name must be between 2 and 100 characters.',
      });
    }

    const trimmedDesc = description ? String(description).trim() : '';

    if (db.isPostgresAvailable()) {
      const result = await db.query(
        `INSERT INTO departments (department_name, description)
         VALUES ($1, $2)
         RETURNING *;`,
        [trimmedName, trimmedDesc]
      );
      return res.status(201).json({
        success: true,
        message: `Department "${trimmedName}" created successfully.`,
        data: {
          ...result.rows[0],
          total_complaints: 0,
          resolved_count: 0,
          officer_count: 0,
        },
      });
    } else {
      const mDb = db.getMemoryDb();
      const existing = mDb.departments.find(
        (d) => d.department_name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (existing) {
        return res.status(409).json({ success: false, message: 'A department with this name already exists.' });
      }

      const newDept = {
        department_id: mDb.departments.length + 1,
        department_name: trimmedName,
        description: trimmedDesc,
        created_at: new Date().toISOString(),
      };
      mDb.departments.push(newDept);

      return res.status(201).json({
        success: true,
        message: `Department "${trimmedName}" created successfully.`,
        data: {
          ...newDept,
          total_complaints: 0,
          resolved_count: 0,
          officer_count: 0,
        },
      });
    }
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'A department with this name already exists.' });
    }
    console.error('Create department error:', err);
    res.status(500).json({ success: false, message: 'Error creating department.' });
  }
};

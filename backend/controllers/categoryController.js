const db = require('../config/db');
const cache = require('../config/cache');

exports.listCategories = async (req, res) => {
  try {
    res.setHeader('Cache-Control', 'public, max-age=60');
    const CACHE_KEY = 'ref:categories';
    const cached = cache.get(CACHE_KEY);
    if (cached) {
      return res.json({ success: true, data: cached });
    }
    if (db.isPostgresAvailable()) {
      const result = await db.query(`
        SELECT c.*, d.department_name, COUNT(comp.complaint_id) AS complaint_count
        FROM categories c
        LEFT JOIN departments d ON c.default_department_id = d.department_id
        LEFT JOIN complaints comp ON c.category_id = comp.category_id
        GROUP BY c.category_id, d.department_name
        ORDER BY c.category_group, c.category_name;
      `);
      cache.set(CACHE_KEY, result.rows, 5 * 60 * 1000);
      return res.json({ success: true, data: result.rows });
    } else {
      const mDb = db.getMemoryDb();
      const list = mDb.categories.map((c) => {
        const d = mDb.departments.find((x) => x.department_id === c.default_department_id);
        const count = mDb.complaints.filter((comp) => comp.category_id === c.category_id).length;
        return {
          ...c,
          department_name: d ? d.department_name : null,
          complaint_count: count,
        };
      });
      cache.set(CACHE_KEY, list, 5 * 60 * 1000);
      return res.json({ success: true, data: list });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error retrieving categories.' });
  }
};

exports.createCategory = async (req, res) => {
  try {
    const { category_name, category_group, description, default_department_id } = req.body;
    if (!category_name || !category_group) {
      return res.status(422).json({ success: false, message: 'Category name and group are required.' });
    }

    const trimmedName = String(category_name).trim();
    const trimmedGroup = String(category_group).trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      return res.status(422).json({ success: false, message: 'Category name must be between 2 and 100 characters.' });
    }
    if (trimmedGroup.length < 2 || trimmedGroup.length > 50) {
      return res.status(422).json({ success: false, message: 'Category group must be between 2 and 50 characters.' });
    }

    const trimmedDesc = description ? String(description).trim().slice(0, 255) : null;
    let deptId = null;
    if (default_department_id !== undefined && default_department_id !== null && default_department_id !== '') {
      const parsedDept = parseInt(default_department_id, 10);
      if (Number.isNaN(parsedDept) || parsedDept <= 0) {
        return res.status(422).json({ success: false, message: 'default_department_id must be a valid positive integer.' });
      }
      deptId = parsedDept;
    }

    if (db.isPostgresAvailable()) {
      const result = await db.query(
        `INSERT INTO categories (category_name, category_group, description, default_department_id)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [trimmedName, trimmedGroup, trimmedDesc, deptId]
      );
      cache.invalidate('ref:categories');
      return res.status(201).json({ success: true, data: result.rows[0] });
    } else {
      const mDb = db.getMemoryDb();
      const existing = mDb.categories.find((c) => c.category_name.toLowerCase() === trimmedName.toLowerCase());
      if (existing) {
        return res.status(409).json({ success: false, message: 'A category with this name already exists.' });
      }
      const newCat = {
        category_id: mDb.categories.length + 1,
        category_name: trimmedName,
        category_group: trimmedGroup,
        description: trimmedDesc || '',
        default_department_id: deptId,
        is_active: true,
      };
      mDb.categories.push(newCat);
      cache.invalidate('ref:categories');
      return res.status(201).json({ success: true, data: newCat });
    }
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'A category with this name already exists.' });
    }
    res.status(500).json({ success: false, message: 'Error creating category.' });
  }
};

exports.updateCategory = async (req, res) => {
  try {
    const categoryId = parseInt(req.params.id, 10);
    if (Number.isNaN(categoryId) || categoryId <= 0) {
      return res.status(422).json({ success: false, message: 'Invalid category ID specified.' });
    }

    const { category_name, category_group, description, default_department_id } = req.body;
    let trimmedName = undefined;
    let trimmedGroup = undefined;
    let trimmedDesc = undefined;
    let deptId = undefined;

    if (category_name !== undefined) {
      trimmedName = String(category_name).trim();
      if (trimmedName.length < 2 || trimmedName.length > 100) {
        return res.status(422).json({ success: false, message: 'Category name must be between 2 and 100 characters.' });
      }
    }

    if (category_group !== undefined) {
      trimmedGroup = String(category_group).trim();
      if (trimmedGroup.length < 2 || trimmedGroup.length > 50) {
        return res.status(422).json({ success: false, message: 'Category group must be between 2 and 50 characters.' });
      }
    }

    if (description !== undefined) {
      trimmedDesc = description ? String(description).trim().slice(0, 255) : null;
    }

    if (default_department_id !== undefined) {
      if (default_department_id === null || default_department_id === '') {
        deptId = null;
      } else {
        const parsedDept = parseInt(default_department_id, 10);
        if (Number.isNaN(parsedDept) || parsedDept <= 0) {
          return res.status(422).json({ success: false, message: 'default_department_id must be a valid positive integer.' });
        }
        deptId = parsedDept;
      }
    }

    if (db.isPostgresAvailable()) {
      // Check existence
      const checkRes = await db.query('SELECT * FROM categories WHERE category_id = $1', [categoryId]);
      if (checkRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Category not found.' });
      }

      const existingCat = checkRes.rows[0];
      const finalName = trimmedName !== undefined ? trimmedName : existingCat.category_name;
      const finalGroup = trimmedGroup !== undefined ? trimmedGroup : existingCat.category_group;
      const finalDesc = trimmedDesc !== undefined ? trimmedDesc : existingCat.description;
      const finalDept = deptId !== undefined ? deptId : existingCat.default_department_id;

      const updateRes = await db.query(
        `UPDATE categories
         SET category_name = $1,
             category_group = $2,
             description = $3,
             default_department_id = $4
         WHERE category_id = $5
         RETURNING *;`,
        [finalName, finalGroup, finalDesc, finalDept, categoryId]
      );

      // Return category with department_name and complaint_count
      const enrichedRes = await db.query(
        `SELECT c.*, d.department_name, COUNT(comp.complaint_id) AS complaint_count
         FROM categories c
         LEFT JOIN departments d ON c.default_department_id = d.department_id
         LEFT JOIN complaints comp ON c.category_id = comp.category_id
         WHERE c.category_id = $1
         GROUP BY c.category_id, d.department_name;`,
        [categoryId]
      );

      cache.invalidate('ref:categories');
      return res.json({ success: true, data: enrichedRes.rows[0] || updateRes.rows[0] });
    } else {
      const mDb = db.getMemoryDb();
      const cat = mDb.categories.find((c) => c.category_id === categoryId);
      if (!cat) {
        return res.status(404).json({ success: false, message: 'Category not found.' });
      }

      if (trimmedName !== undefined) {
        const dup = mDb.categories.find(
          (c) => c.category_id !== categoryId && c.category_name.toLowerCase() === trimmedName.toLowerCase()
        );
        if (dup) {
          return res.status(409).json({ success: false, message: 'A category with this name already exists.' });
        }
        cat.category_name = trimmedName;
      }
      if (trimmedGroup !== undefined) cat.category_group = trimmedGroup;
      if (trimmedDesc !== undefined) cat.description = trimmedDesc;
      if (deptId !== undefined) cat.default_department_id = deptId;

      const d = mDb.departments.find((x) => x.department_id === cat.default_department_id);
      const count = mDb.complaints.filter((comp) => comp.category_id === cat.category_id).length;
      cache.invalidate('ref:categories');
      return res.json({
        success: true,
        data: {
          ...cat,
          department_name: d ? d.department_name : null,
          complaint_count: count,
        },
      });
    }
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'A category with this name already exists.' });
    }
    res.status(500).json({ success: false, message: 'Error updating category.' });
  }
};

exports.toggleCategoryStatus = async (req, res) => {
  try {
    const categoryId = parseInt(req.params.id, 10);
    if (Number.isNaN(categoryId) || categoryId <= 0) {
      return res.status(422).json({ success: false, message: 'Invalid category ID specified.' });
    }

    if (db.isPostgresAvailable()) {
      const checkRes = await db.query('SELECT * FROM categories WHERE category_id = $1', [categoryId]);
      if (checkRes.rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Category not found.' });
      }

      const category = checkRes.rows[0];

      // If active and being toggled to inactive, ensure no OPEN complaints exist
      if (category.is_active) {
        const openRes = await db.query(
          `SELECT COUNT(*) AS open_count
           FROM complaints
           WHERE category_id = $1 AND status NOT IN ('RESOLVED', 'CLOSED', 'REJECTED');`,
          [categoryId]
        );
        const openCount = parseInt(openRes.rows[0].open_count, 10);
        if (openCount > 0) {
          return res.status(400).json({
            success: false,
            message: `Cannot deactivate category with ${openCount} active open complaint(s). Please resolve or reassign them first.`,
          });
        }
      }

      const updateRes = await db.query(
        `UPDATE categories
         SET is_active = NOT is_active
         WHERE category_id = $1
         RETURNING *;`,
        [categoryId]
      );

      const enrichedRes = await db.query(
        `SELECT c.*, d.department_name, COUNT(comp.complaint_id) AS complaint_count
         FROM categories c
         LEFT JOIN departments d ON c.default_department_id = d.department_id
         LEFT JOIN complaints comp ON c.category_id = comp.category_id
         WHERE c.category_id = $1
         GROUP BY c.category_id, d.department_name;`,
        [categoryId]
      );

      cache.invalidate('ref:categories');
      return res.json({
        success: true,
        message: `Category "${category.category_name}" has been ${category.is_active ? 'deactivated' : 'activated'}.`,
        data: enrichedRes.rows[0] || updateRes.rows[0],
      });
    } else {
      const mDb = db.getMemoryDb();
      const cat = mDb.categories.find((c) => c.category_id === categoryId);
      if (!cat) {
        return res.status(404).json({ success: false, message: 'Category not found.' });
      }

      if (cat.is_active) {
        const openCount = mDb.complaints.filter(
          (comp) => comp.category_id === categoryId && !['RESOLVED', 'CLOSED', 'REJECTED'].includes(comp.status)
        ).length;
        if (openCount > 0) {
          return res.status(400).json({
            success: false,
            message: `Cannot deactivate category with ${openCount} active open complaint(s).`,
          });
        }
      }

      cat.is_active = !cat.is_active;
      const d = mDb.departments.find((x) => x.department_id === cat.default_department_id);
      const count = mDb.complaints.filter((comp) => comp.category_id === cat.category_id).length;

      cache.invalidate('ref:categories');
      return res.json({
        success: true,
        message: `Category "${cat.category_name}" has been ${!cat.is_active ? 'deactivated' : 'activated'}.`,
        data: {
          ...cat,
          department_name: d ? d.department_name : null,
          complaint_count: count,
        },
      });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: 'Error toggling category status.' });
  }
};

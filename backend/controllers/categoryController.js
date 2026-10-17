const db = require('../config/db');
const cache = require('../config/cache');

const CACHE_KEY = 'ref:categories';
const OPEN_STATUSES_EXCLUDED = "('RESOLVED', 'CLOSED', 'REJECTED', 'WITHDRAWN')";

const ENRICHED_SELECT = `
  SELECT c.*, d.department_name, COUNT(comp.complaint_id) AS complaint_count
  FROM categories c
  LEFT JOIN departments d ON c.default_department_id = d.department_id
  LEFT JOIN complaints comp ON c.category_id = comp.category_id
`;

async function findEnriched(categoryId) {
  const res = await db.query(`${ENRICHED_SELECT} WHERE c.category_id = $1 GROUP BY c.category_id, d.department_name`, [categoryId]);
  return res.rows[0];
}

const duplicateName = (res) => res.status(409).json({ success: false, message: 'A category with this name already exists.' });

exports.listCategories = async (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  const cached = cache.get(CACHE_KEY);
  if (cached) {
    return res.json({ success: true, data: cached });
  }
  const result = await db.query(`${ENRICHED_SELECT} GROUP BY c.category_id, d.department_name ORDER BY c.category_group, c.category_name`);
  cache.set(CACHE_KEY, result.rows, 5 * 60 * 1000);
  res.json({ success: true, data: result.rows });
};

exports.createCategory = async (req, res) => {
  const { category_name, category_group, description, default_department_id } = req.valid.body;
  try {
    const result = await db.query(
      `INSERT INTO categories (category_name, category_group, description, default_department_id)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [category_name, category_group, description, default_department_id ?? null]
    );
    cache.invalidate(CACHE_KEY);
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return duplicateName(res);
    throw err;
  }
};

exports.updateCategory = async (req, res) => {
  const { id } = req.valid.params;
  const changes = req.valid.body;

  const checkRes = await db.query('SELECT * FROM categories WHERE category_id = $1', [id]);
  const existing = checkRes.rows[0];
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Category not found.' });
  }

  try {
    await db.query(
      `UPDATE categories
          SET category_name = $1, category_group = $2, description = $3, default_department_id = $4
        WHERE category_id = $5`,
      [
        changes.category_name ?? existing.category_name,
        changes.category_group ?? existing.category_group,
        changes.description !== undefined ? changes.description : existing.description,
        changes.default_department_id !== undefined ? changes.default_department_id : existing.default_department_id,
        id,
      ]
    );
  } catch (err) {
    if (err.code === '23505') return duplicateName(res);
    throw err;
  }

  cache.invalidate(CACHE_KEY);
  res.json({ success: true, data: await findEnriched(id) });
};

exports.toggleCategoryStatus = async (req, res) => {
  const { id } = req.valid.params;
  const checkRes = await db.query('SELECT * FROM categories WHERE category_id = $1', [id]);
  const category = checkRes.rows[0];
  if (!category) {
    return res.status(404).json({ success: false, message: 'Category not found.' });
  }

  // A category with open complaints cannot be switched off
  if (category.is_active) {
    const openRes = await db.query(
      `SELECT COUNT(*) AS open_count FROM complaints
        WHERE category_id = $1 AND status NOT IN ${OPEN_STATUSES_EXCLUDED}`,
      [id]
    );
    const openCount = parseInt(openRes.rows[0].open_count, 10);
    if (openCount > 0) {
      return res.status(409).json({
        success: false,
        message: `Cannot deactivate category with ${openCount} active open complaint(s). Please resolve or reassign them first.`,
      });
    }
  }

  await db.query('UPDATE categories SET is_active = NOT is_active WHERE category_id = $1', [id]);
  cache.invalidate(CACHE_KEY);
  res.json({
    success: true,
    message: `Category "${category.category_name}" has been ${category.is_active ? 'deactivated' : 'activated'}.`,
    data: await findEnriched(id),
  });
};

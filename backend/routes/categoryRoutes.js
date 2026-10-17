const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const schemas = require('../validation/adminSchemas');
const categoryController = require('../controllers/categoryController');

const byId = { params: schemas.categoryIdParams };

router.get('/', asyncHandler(categoryController.listCategories));
router.post('/', authenticateToken, authorizeRoles('ADMIN'), validate({ body: schemas.createCategoryBody }), asyncHandler(categoryController.createCategory));
router.patch('/:id', authenticateToken, authorizeRoles('ADMIN'), validate({ ...byId, body: schemas.updateCategoryBody }), asyncHandler(categoryController.updateCategory));
router.patch('/:id/status', authenticateToken, authorizeRoles('ADMIN'), validate(byId), asyncHandler(categoryController.toggleCategoryStatus));

module.exports = router;
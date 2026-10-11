const express = require('express');
const router = express.Router();
const categoryController = require('../controllers/categoryController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.get('/', categoryController.listCategories);
router.post('/', authenticateToken, authorizeRoles('ADMIN'), categoryController.createCategory);
router.patch('/:id', authenticateToken, authorizeRoles('ADMIN'), categoryController.updateCategory);
router.patch('/:id/status', authenticateToken, authorizeRoles('ADMIN'), categoryController.toggleCategoryStatus);

module.exports = router;

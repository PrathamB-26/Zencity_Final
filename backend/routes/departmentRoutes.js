const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/departmentController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.get('/', departmentController.listDepartments);
router.post('/', authenticateToken, authorizeRoles('ADMIN'), departmentController.createDepartment);

module.exports = router;

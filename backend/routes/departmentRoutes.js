const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const schemas = require('../validation/adminSchemas');
const departmentController = require('../controllers/departmentController');

router.get('/', asyncHandler(departmentController.listDepartments));
router.post('/', authenticateToken, authorizeRoles('ADMIN'), validate({ body: schemas.createDepartmentBody }), asyncHandler(departmentController.createDepartment));

module.exports = router;
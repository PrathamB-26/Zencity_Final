const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const schemas = require('../validation/adminSchemas');
const wardController = require('../controllers/wardController');

router.get('/', asyncHandler(wardController.listWards));
router.post('/', authenticateToken, authorizeRoles('ADMIN'), validate({ body: schemas.createWardBody }), asyncHandler(wardController.createWard));

module.exports = router;
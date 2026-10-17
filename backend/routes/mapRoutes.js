const express = require('express');
const router = express.Router();
const mapController = require('../controllers/mapController');
const { authenticateToken } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');

router.get('/', authenticateToken, asyncHandler(mapController.getMapComplaints));
router.get('/complaints', authenticateToken, asyncHandler(mapController.getMapComplaints));

module.exports = router;
const express = require('express');
const router = express.Router();
const mapController = require('../controllers/mapController');

const { authenticateToken } = require('../middleware/auth');

router.get('/', authenticateToken, mapController.getMapComplaints);
router.get('/complaints', authenticateToken, mapController.getMapComplaints);

module.exports = router;

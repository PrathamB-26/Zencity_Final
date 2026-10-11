const express = require('express');
const router = express.Router();
const wardController = require('../controllers/wardController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.get('/', wardController.listWards);
router.post('/', authenticateToken, authorizeRoles('ADMIN'), wardController.createWard);

module.exports = router;

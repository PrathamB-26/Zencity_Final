const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

router.get('/', authenticateToken, authorizeRoles('ADMIN'), userController.listUsers);
router.get('/officers', authenticateToken, authorizeRoles('ADMIN', 'OFFICER'), userController.listOfficers);
router.patch('/:id', authenticateToken, authorizeRoles('ADMIN'), userController.updateUserStatus);
router.patch('/:id/status', authenticateToken, authorizeRoles('ADMIN'), userController.updateUserStatus);

module.exports = router;

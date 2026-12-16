const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const schemas = require('../validation/adminSchemas');
const notificationController = require('../controllers/notificationController');

router.get('/', authenticateToken, asyncHandler(notificationController.listNotifications));
router.get('/stream', authenticateToken, notificationController.streamNotifications);
router.get('/unread-count', authenticateToken, asyncHandler(notificationController.getUnreadCount));
router.patch('/read', authenticateToken, asyncHandler(notificationController.markAsRead));
router.patch('/:id/read', authenticateToken, validate({ params: schemas.notificationIdParams }), asyncHandler(notificationController.markAsRead));

module.exports = router;
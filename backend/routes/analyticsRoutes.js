const express = require('express');
const router = express.Router();
const analyticsController = require('../controllers/analyticsController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');

// Summary for quick metrics (Admin only)
router.get('/summary', authenticateToken, authorizeRoles('ADMIN'), analyticsController.getSummary);

// Full JSON payload (Admin only)
router.get('/full', authenticateToken, authorizeRoles('ADMIN'), analyticsController.getFullAnalytics);

// Direct chart PNG serving (Admin only)
router.get('/charts/:name', authenticateToken, authorizeRoles('ADMIN'), analyticsController.getChartImage);

// DB Views fast statistics (Admin only)
router.get('/db-views', authenticateToken, authorizeRoles('ADMIN'), analyticsController.getDatabaseViewStats);

// Trigger refresh (Admin only)
router.post('/refresh', authenticateToken, authorizeRoles('ADMIN'), analyticsController.refreshAnalytics);

// Export complaints CSV (Admin only)
router.get('/export/complaints.csv', authenticateToken, authorizeRoles('ADMIN'), analyticsController.exportComplaintsCSV);

// CSV Data Export (Admin only)
router.get('/export', authenticateToken, authorizeRoles('ADMIN'), analyticsController.exportData);

module.exports = router;

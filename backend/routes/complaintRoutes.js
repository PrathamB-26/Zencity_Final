const express = require('express');
const router = express.Router();
const complaintController = require('../controllers/complaintController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const upload = require('../middleware/upload');

// Create complaint (Citizen, or any authenticated user)
router.post('/', authenticateToken, upload.single('image'), upload.validateUploadedImage, complaintController.createComplaint);

// List complaints (role-isolated)
router.get('/', authenticateToken, complaintController.listComplaints);

// Public docket lookup by unguessable tracking code (unauthenticated, status-level data only)
router.get('/public/:code', complaintController.getPublicDocket);

// Get single complaint with details & history
router.get('/:id', authenticateToken, complaintController.getComplaintById);

// Update status (Officer or Admin)
router.patch('/:id/status', authenticateToken, authorizeRoles('OFFICER', 'ADMIN'), complaintController.updateStatus);

// Assign complaint (Admin only)
router.patch('/:id/assign', authenticateToken, authorizeRoles('ADMIN'), complaintController.assignComplaint);

// Dispute complaint resolution (Citizen only)
router.post('/:id/dispute', authenticateToken, authorizeRoles('CITIZEN'), complaintController.disputeComplaint);

// Edit complaint content (Citizen — SUBMITTED status only; Admin — any status)
router.patch('/:id', authenticateToken, authorizeRoles('CITIZEN', 'ADMIN'), upload.single('image'), upload.validateUploadedImage, complaintController.updateComplaint);

// Withdraw complaint (Citizen only — SUBMITTED or ASSIGNED)
router.post('/:id/withdraw', authenticateToken, authorizeRoles('CITIZEN'), complaintController.withdrawComplaint);

module.exports = router;

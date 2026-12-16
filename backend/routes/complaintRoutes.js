const express = require('express');
const router = express.Router();
const complaintController = require('../controllers/complaintController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const upload = require('../middleware/upload');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const schemas = require('../validation/complaintSchemas');

const byId = { params: schemas.complaintIdParams };

// Create complaint (Citizen, or any authenticated user)
router.post('/', authenticateToken, upload.single('image'), upload.validateUploadedImage,
  validate({ body: schemas.createComplaintBody }), asyncHandler(complaintController.createComplaint));

// List complaints (role-scoped; officers default to their own queue, ?assigned=all widens it)
router.get('/', authenticateToken, validate({ query: schemas.listComplaintsQuery }),
  asyncHandler(complaintController.listComplaints));

// Public docket lookup by unguessable tracking code (unauthenticated, status-level data only)
router.get('/public/:code', validate({ params: schemas.trackingCodeParams }),
  asyncHandler(complaintController.getPublicDocket));

// Get single complaint with details & history
router.get('/:id', authenticateToken, validate(byId), asyncHandler(complaintController.getComplaintById));

// Complaint photo, for the same people who may open the complaint
router.get('/:id/photo', authenticateToken, validate(byId), asyncHandler(complaintController.getComplaintPhoto));

// ML Resolution Time Estimation
router.get('/:id/estimate', authenticateToken, validate(byId), asyncHandler(complaintController.getResolutionEstimate));

// Update status (Officer or Admin)
router.patch('/:id/status', authenticateToken, authorizeRoles('OFFICER', 'ADMIN'),
  validate({ ...byId, body: schemas.updateStatusBody }), asyncHandler(complaintController.updateStatus));

// Assign complaint (Admin only)
router.patch('/:id/assign', authenticateToken, authorizeRoles('ADMIN'),
  validate({ ...byId, body: schemas.assignBody }), asyncHandler(complaintController.assignComplaint));

// Dispute complaint resolution (Citizen only)
router.post('/:id/dispute', authenticateToken, authorizeRoles('CITIZEN'),
  validate({ ...byId, body: schemas.disputeBody }), asyncHandler(complaintController.disputeComplaint));

// Edit complaint content (Citizen — SUBMITTED status only; Admin — any status)
router.patch('/:id', authenticateToken, authorizeRoles('CITIZEN', 'ADMIN'), upload.single('image'),
  upload.validateUploadedImage, validate({ ...byId, body: schemas.editComplaintBody }),
  asyncHandler(complaintController.updateComplaint));

// Withdraw complaint (Citizen only — SUBMITTED or ASSIGNED)
router.post('/:id/withdraw', authenticateToken, authorizeRoles('CITIZEN'), validate(byId),
  asyncHandler(complaintController.withdrawComplaint));

module.exports = router;

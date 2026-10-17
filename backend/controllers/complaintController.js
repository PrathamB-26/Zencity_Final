const service = require('../services/complaintService');
const { discardUpload } = require('../middleware/upload');

// HTTP layer for complaints: inputs arrive validated on req.valid (see routes and
// validation/complaintSchemas.js); rules live in services/complaintService.js.

const uploadedPath = (req) => (req.file ? `/uploads/${req.file.filename}` : null);

// Deletes the stored upload when the service rejects the request, then rethrows.
async function withUploadCleanup(req, fn) {
  try {
    return await fn();
  } catch (err) {
    discardUpload(req);
    throw err;
  }
}

exports.createComplaint = async (req, res) => {
  const complaint = await withUploadCleanup(req, () =>
    service.createComplaint(req.user, req.valid.body, uploadedPath(req)));
  res.status(201).json({ success: true, complaint });
};

exports.listComplaints = async (req, res) => {
  const filters = req.valid.query;
  const { rows, total } = await service.listComplaints(req.user, filters);
  res.json({
    success: true,
    data: rows,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  });
};

exports.getComplaintById = async (req, res) => {
  const complaint = await service.getComplaint(req.user, req.valid.params.id);
  res.json({ success: true, complaint });
};

exports.getPublicDocket = async (req, res) => {
  const complaint = await service.getPublicDocket(req.valid.params.code);
  res.json({ success: true, complaint });
};

exports.updateStatus = async (req, res) => {
  const { status, remarks } = req.valid.body;
  await service.updateStatus(req.user, req.valid.params.id, status, remarks);
  res.json({ success: true, message: `Status updated to ${status}.` });
};

exports.assignComplaint = async (req, res) => {
  const { status } = await service.assignComplaint(req.user, req.valid.params.id, req.valid.body);
  res.json({
    success: true,
    status,
    message: status === 'ASSIGNED'
      ? 'Complaint assigned successfully.'
      : 'Complaint routed to the department. Assign an officer to move it to ASSIGNED.',
  });
};

exports.disputeComplaint = async (req, res) => {
  await service.disputeComplaint(req.user, req.valid.params.id, req.valid.body.dispute_reason);
  res.json({
    success: true,
    message: 'Complaint resolution disputed successfully. Ticket has been reopened for review.',
  });
};

exports.updateComplaint = async (req, res) => {
  const changes = req.valid.body;
  const hasChange = changes.title !== undefined || changes.description !== undefined
    || changes.location_text !== undefined || !!req.file;
  if (!hasChange) {
    return res.status(422).json({
      success: false,
      message: 'At least one field (title, description, location_text, or image) must be provided.',
    });
  }
  const complaint = await withUploadCleanup(req, () =>
    service.editComplaint(req.user, req.valid.params.id, changes, uploadedPath(req)));
  res.json({ success: true, complaint });
};

exports.withdrawComplaint = async (req, res) => {
  await service.withdrawComplaint(req.user, req.valid.params.id);
  res.json({ success: true, message: 'Complaint withdrawn successfully.' });
};

// Re-exported for tests and callers that used them from the controller
exports.VALID_TRANSITIONS = service.VALID_TRANSITIONS;
exports.ADMIN_OVERRIDE_TRANSITIONS = service.ADMIN_OVERRIDE_TRANSITIONS;
exports.calculateDueDate = service.calculateDueDate;
exports.checkStatusTransition = service.checkStatusTransition;
exports.nextResolvedAt = service.nextResolvedAt;

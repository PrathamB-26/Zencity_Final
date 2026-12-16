const service = require('../services/complaintService');
const { getStorage } = require('../services/storage');
const { discardUpload } = require('../middleware/upload');

// HTTP layer for complaints: inputs arrive validated on req.valid (see routes and
// validation/complaintSchemas.js); rules live in services/complaintService.js.

// Moves a validated upload into photo storage, runs fn(key), and removes the stored
// photo again if fn rejects the request. Without an upload, fn(null) runs as is.
async function withStoredPhoto(req, fn) {
  if (!req.file) return fn(null);
  const key = req.file.filename;
  try {
    await getStorage().save(req.file.path, key);
  } catch (err) {
    discardUpload(req);
    throw err;
  }
  try {
    return await fn(key);
  } catch (err) {
    await getStorage().remove(key);
    throw err;
  }
}

exports.createComplaint = async (req, res) => {
  const complaint = await withStoredPhoto(req, (key) => service.createComplaint(req.user, req.valid.body, key));
  res.status(201).json({ success: true, complaint });
};

// Streams a complaint photo to someone allowed to see the complaint (never public).
exports.getComplaintPhoto = async (req, res) => {
  const photo = await service.getComplaintPhoto(req.user, req.valid.params.id);
  if (photo && photo.url) {
    if (req.headers.accept && req.headers.accept.includes('application/json')) {
      return res.json({ success: true, url: photo.url });
    }
    return res.redirect(302, photo.url);
  }
  res.setHeader('Content-Type', photo.contentType);
  if (photo.size) res.setHeader('Content-Length', photo.size);
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  photo.body.on('error', () => res.destroy());
  photo.body.pipe(res);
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

exports.getResolutionEstimate = async (req, res) => {
  const estimate = await service.getResolutionEstimate(req.user, req.valid.params.id);
  res.json({ success: true, ...estimate });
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
  const complaint = await withStoredPhoto(req, (key) =>
    service.editComplaint(req.user, req.valid.params.id, changes, key));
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

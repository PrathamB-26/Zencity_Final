const withTransaction = require('../db/withTransaction');
const { getStorage, toKey } = require('./storage');
const repo = require('../repositories/complaintRepository');
const { canView, maskCitizenContact } = require('./complaintScope');
const { sendStatusUpdateEmail } = require('./emailService');
const { HttpError, badRequest, forbidden, notFound, conflict, unprocessable } = require('../utils/httpError');

// Valid status transitions state machine
const VALID_TRANSITIONS = {
  SUBMITTED: ['ASSIGNED', 'REJECTED', 'WITHDRAWN'],
  ASSIGNED: ['IN_PROGRESS', 'REJECTED', 'WITHDRAWN'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

// Extra transitions only an admin may make, each requiring remarks: reopening a
// finished case and reinstating a rejected one. Everything else follows VALID_TRANSITIONS.
const ADMIN_OVERRIDE_TRANSITIONS = {
  RESOLVED: ['IN_PROGRESS'],
  CLOSED: ['IN_PROGRESS'],
  REJECTED: ['SUBMITTED'],
};

// Complaints can only be (re)assigned while still open for dispatch.
const ASSIGNABLE_STATUSES = ['SUBMITTED', 'ASSIGNED'];
const WITHDRAWABLE_STATUSES = ['SUBMITTED', 'ASSIGNED'];
const SLA_HOURS = { CRITICAL: 24, HIGH: 48, MEDIUM: 96, LOW: 168 };

function calculateDueDate(priority, startDate = new Date()) {
  const hours = SLA_HOURS[priority] || 96;
  return new Date(startDate.getTime() + hours * 3600 * 1000);
}

// Validates a status change. Returns null when allowed, or { status, message } to reject.
function checkStatusTransition(current, newStatus, role, remarks) {
  const allowed = VALID_TRANSITIONS[current.status] || [];
  if (!allowed.includes(newStatus)) {
    const override = role === 'ADMIN' && (ADMIN_OVERRIDE_TRANSITIONS[current.status] || []).includes(newStatus);
    if (!override) {
      const adminExtra = role === 'ADMIN' ? (ADMIN_OVERRIDE_TRANSITIONS[current.status] || []) : [];
      const options = [...allowed, ...adminExtra];
      return {
        status: 400,
        message: `Invalid status transition from ${current.status} to ${newStatus}. Allowed: ${options.join(', ') || 'none'}`,
      };
    }
    if (!remarks) {
      return { status: 422, message: `Remarks are required to move a ${current.status} complaint back to ${newStatus}.` };
    }
  }
  // ASSIGNED always means an officer has the case; use the assign endpoint to pick one.
  if (newStatus === 'ASSIGNED' && !current.assigned_officer_id) {
    return { status: 409, message: 'Assign an officer through the assignment endpoint before marking a complaint ASSIGNED.' };
  }
  return null;
}

// resolved_at is set when a case is first resolved, kept when it is closed, and cleared when it reopens.
function nextResolvedAt(current, newStatus) {
  if (newStatus === 'RESOLVED') return current.resolved_at || new Date();
  if (newStatus === 'CLOSED') return current.resolved_at || null;
  return null;
}

// Emails are best-effort and sent after the transaction commits.
async function emailCitizen(complaint, oldStatus, newStatus, remarks) {
  const citizen = await repo.findUser(null, complaint.user_id).catch(() => null);
  if (!citizen) return;
  sendStatusUpdateEmail({
    toEmail: citizen.email,
    toName: citizen.name,
    complaintId: complaint.complaint_id,
    complaintTitle: complaint.title,
    oldStatus,
    newStatus,
    remarks,
  }).catch((err) => console.warn('[Email] Status update email failed:', err.message));
}

function removeStoredPhoto(stored) {
  const key = toKey(stored);
  if (key) getStorage().remove(key).catch(() => {});
}

async function lockOrThrow(client, id) {
  const complaint = await repo.lockById(client, id);
  if (!complaint) throw notFound('Complaint not found.');
  return complaint;
}

// ----------------------------------------------------------------------------
async function createComplaint(user, input, imagePath) {
  if (input.priority === 'CRITICAL') {
    throw unprocessable('CRITICAL priority can only be set by municipal staff. Choose HIGH for urgent issues.');
  }
  return withTransaction(async (client) => {
    const category = await repo.categoryDepartment(client, input.category_id);
    if (!category) throw badRequest('Unknown category_id.');
    if (!category.is_active) throw unprocessable('This category is no longer accepting new complaints.');
    if (!(await repo.exists(client, 'wards', 'ward_id', input.ward_id))) throw badRequest('Unknown ward_id.');

    const complaint = await repo.insert(client, {
      userId: user.userId,
      categoryId: input.category_id,
      departmentId: category.default_department_id,
      wardId: input.ward_id,
      title: input.title,
      description: input.description,
      image: imagePath,
      locationText: input.location_text,
      latitude: input.latitude,
      longitude: input.longitude,
      priority: input.priority,
      dueDate: calculateDueDate(input.priority),
    });
    await repo.addHistory(client, {
      complaintId: complaint.complaint_id, oldStatus: null, newStatus: 'SUBMITTED',
      changedBy: user.userId, remarks: 'Complaint registered by citizen.',
    });
    await repo.notify(client, [user.userId], complaint.complaint_id, 'COMPLAINT_SUBMITTED',
      `Your complaint #${complaint.complaint_id} '${input.title}' has been successfully submitted.`);
    return complaint;
  });
}

async function listComplaints(user, filters) {
  return repo.list(user, filters);
}

async function getComplaint(user, id) {
  const complaint = await repo.findDetail(id);
  if (!complaint) throw notFound('Complaint not found.');
  if (!canView(user, complaint)) {
    throw forbidden(user.role === 'CITIZEN'
      ? 'Forbidden: You can only view your own complaints.'
      : 'Forbidden: This complaint is not assigned to you or your department.');
  }
  maskCitizenContact(complaint, user);
  complaint.history = await repo.findHistory(id);
  return complaint;
}

async function getPublicDocket(code) {
  const docket = await repo.findPublicByTrackingCode(code);
  if (!docket) throw notFound('No complaint matches this tracking code.');
  return docket;
}

async function updateStatus(user, id, newStatus, remarks) {
  const { current } = await withTransaction(async (client) => {
    const complaint = await lockOrThrow(client, id);
    if (user.role === 'OFFICER' && complaint.assigned_officer_id !== user.userId) {
      throw forbidden('You can only update complaints assigned to you.');
    }
    const rejection = checkStatusTransition(complaint, newStatus, user.role, remarks);
    if (rejection) throw new HttpError(rejection.status, rejection.message);
    await repo.update(client, id, { status: newStatus, resolved_at: nextResolvedAt(complaint, newStatus) });
    await repo.addHistory(client, {
      complaintId: id, oldStatus: complaint.status, newStatus,
      changedBy: user.userId, remarks: remarks || `Status transitioned to ${newStatus}`,
    });
    await repo.notify(client, [complaint.user_id], id, 'STATUS_UPDATE',
      `Your complaint #${id} status changed to ${newStatus}. Remarks: ${remarks || 'None'}`);
    return { current: complaint };
  });
  emailCitizen(current, current.status, newStatus, remarks);
}

async function assignComplaint(admin, id, { department_id: deptId, assigned_officer_id: officerId, priority, remarks }) {
  const result = await withTransaction(async (client) => {
    const current = await lockOrThrow(client, id);
    if (!ASSIGNABLE_STATUSES.includes(current.status)) {
      throw conflict(`Cannot assign a complaint in ${current.status} status. Only SUBMITTED or ASSIGNED complaints can be assigned.`);
    }

    let officerDeptId = null;
    if (officerId) {
      const officer = await repo.findUser(client, officerId);
      if (!officer || officer.role !== 'OFFICER' || !officer.is_active) {
        throw unprocessable('assigned_officer_id must be an active OFFICER account.');
      }
      officerDeptId = officer.department_id;
    }
    if (deptId && !(await repo.exists(client, 'departments', 'department_id', deptId))) {
      throw unprocessable('Unknown department_id.');
    }
    if (officerId && deptId && officerDeptId && officerDeptId !== deptId) {
      throw unprocessable('The selected officer does not belong to the selected department.');
    }
    // Assigning only an officer must not wipe the complaint's department.
    const finalDeptId = deptId || officerDeptId || current.department_id;

    // Department-only routing keeps the current officer only if they work in that department.
    // Without an officer the complaint stays SUBMITTED: ASSIGNED always means an officer has it.
    let finalOfficerId = officerId || null;
    if (!officerId && current.assigned_officer_id) {
      const currentOfficer = await repo.findUser(client, current.assigned_officer_id);
      if (currentOfficer && currentOfficer.department_id === finalDeptId) finalOfficerId = current.assigned_officer_id;
    }
    const finalStatus = finalOfficerId ? 'ASSIGNED' : 'SUBMITTED';

    // Staff may re-prioritise on assignment; the SLA deadline restarts from the filing time.
    const fields = { department_id: finalDeptId, assigned_officer_id: finalOfficerId, status: finalStatus };
    if (priority && priority !== current.priority) {
      fields.priority = priority;
      fields.due_date = calculateDueDate(priority, new Date(current.created_at));
    }
    await repo.update(client, id, fields);

    const historyRemarks = remarks || (finalOfficerId
      ? 'Assigned to municipal department and handling officer.'
      : 'Routed to the responsible department; awaiting officer assignment.');
    await repo.addHistory(client, {
      complaintId: id, oldStatus: current.status, newStatus: finalStatus, changedBy: admin.userId, remarks: historyRemarks,
    });
    await repo.notify(client, [current.user_id], id, 'COMPLAINT_ASSIGNED', finalOfficerId
      ? `Your complaint #${id} has been assigned for resolution.`
      : `Your complaint #${id} has been routed to the responsible department.`);
    if (officerId) {
      await repo.notify(client, [officerId], id, 'OFFICER_ASSIGNED', `New case #${id} assigned to you: '${current.title}'`);
    }
    return { current, finalStatus, historyRemarks };
  });
  emailCitizen(result.current, result.current.status, result.finalStatus, result.historyRemarks);
  return { status: result.finalStatus };
}

async function disputeComplaint(user, id, reason) {
  await withTransaction(async (client) => {
    const complaint = await lockOrThrow(client, id);
    if (complaint.user_id !== user.userId) throw forbidden('You can only dispute your own complaints.');
    if (complaint.status !== 'RESOLVED' && complaint.status !== 'CLOSED') {
      throw badRequest(`Only resolved or closed complaints can be disputed. Current status: ${complaint.status}.`);
    }
    if (complaint.disputed_at) {
      throw badRequest('This complaint has already been disputed and cannot be disputed again.');
    }

    await repo.update(client, id, { status: 'IN_PROGRESS', resolved_at: null, disputed_at: new Date() });
    await repo.addHistory(client, {
      complaintId: id, oldStatus: complaint.status, newStatus: 'IN_PROGRESS',
      changedBy: user.userId, remarks: `Citizen dispute: ${reason}`,
    });
    if (complaint.assigned_officer_id) {
      await repo.notify(client, [complaint.assigned_officer_id], id, 'COMPLAINT_DISPUTED',
        `Complaint #${id} resolution was disputed by citizen: '${reason}'. Ticket reopened to IN_PROGRESS.`);
    }
    await repo.notify(client, await repo.activeAdminIds(client), id, 'COMPLAINT_DISPUTED',
      `Citizen dispute filed on complaint #${id}: '${reason}'. Reopened to IN_PROGRESS.`);
  });
}

async function editComplaint(user, id, changes, newImagePath) {
  const { updated, replacedImage } = await withTransaction(async (client) => {
    const complaint = await lockOrThrow(client, id);
    if (user.role === 'CITIZEN' && complaint.user_id !== user.userId) {
      throw forbidden('You can only edit your own complaints.');
    }
    if (complaint.status !== 'SUBMITTED' && user.role !== 'ADMIN') {
      throw badRequest('Only SUBMITTED complaints can be edited.');
    }

    const fields = {};
    if (changes.title !== undefined && changes.title !== complaint.title) fields.title = changes.title;
    if (changes.description !== undefined && changes.description !== complaint.description) fields.description = changes.description;
    if (changes.location_text !== undefined && changes.location_text !== complaint.location_text) fields.location_text = changes.location_text;
    if (newImagePath) fields.image = newImagePath;
    if (Object.keys(fields).length === 0) return { updated: complaint, replacedImage: null };

    const row = await repo.update(client, id, fields);
    const changedNames = Object.keys(fields).map((k) => (k === 'location_text' ? 'location' : k === 'image' ? 'photo' : k));
    await repo.addHistory(client, {
      complaintId: id, oldStatus: complaint.status, newStatus: complaint.status, changedBy: user.userId,
      remarks: `Complaint details edited (${changedNames.join(', ')}).`,
    });
    return { updated: row, replacedImage: newImagePath ? complaint.image : null };
  });
  removeStoredPhoto(replacedImage);
  return updated;
}

// Same access rule as the complaint itself; 404 when there is no photo
async function getComplaintPhoto(user, id) {
  const complaint = await repo.findDetail(id);
  if (!complaint) throw notFound('Complaint not found.');
  if (!canView(user, complaint)) throw forbidden('Forbidden: you cannot view this complaint.');
  const key = toKey(complaint.image);
  if (!key) throw notFound('This complaint has no photo.');
  const storage = getStorage();
  if (storage.name === 's3' && typeof storage.getDownloadUrl === 'function') {
    const url = await storage.getDownloadUrl(key, 300);
    return { url };
  }
  return storage.read(key);
}

async function withdrawComplaint(user, id) {
  await withTransaction(async (client) => {
    const complaint = await lockOrThrow(client, id);
    if (complaint.user_id !== user.userId) throw forbidden('You can only withdraw your own complaints.');
    if (!WITHDRAWABLE_STATUSES.includes(complaint.status)) {
      throw badRequest(`Cannot withdraw a complaint in ${complaint.status} status.`);
    }
    await repo.update(client, id, { status: 'WITHDRAWN' });
    await repo.addHistory(client, {
      complaintId: id, oldStatus: complaint.status, newStatus: 'WITHDRAWN',
      changedBy: user.userId, remarks: 'Complaint withdrawn by citizen.',
    });
    if (complaint.assigned_officer_id) {
      await repo.notify(client, [complaint.assigned_officer_id], id, 'COMPLAINT_WITHDRAWN',
        `Complaint #${id} '${complaint.title}' was withdrawn by the citizen. No further work is needed.`);
    }
  });
}

async function getResolutionEstimate(user, id) {
  const complaint = await getComplaint(user, id);

  if (complaint.status === 'RESOLVED' || complaint.status === 'CLOSED') {
    return {
      complaint_id: complaint.complaint_id,
      status: complaint.status,
      is_resolved: true,
      resolved_at: complaint.resolved_at,
      prediction: {
        estimated_hours: 0,
        estimated_days: 0,
        estimated_completion_date: complaint.resolved_at,
        confidence: 'high',
        sla_target_hours: SLA_HOURS[complaint.priority] || 96,
        model_type: 'Completed',
        factors: ['Complaint is already marked as resolved'],
      },
    };
  }

  const PYTHON_API_URL = process.env.PYTHON_API_URL || 'http://127.0.0.1:8000';
  const { getInternalServiceKey } = require('../controllers/analyticsController');

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 2000);
    const internalToken = getInternalServiceKey();

    const response = await fetch(`${PYTHON_API_URL}/api/analytics/predict-resolution`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Token': internalToken,
      },
      body: JSON.stringify({
        category_id: complaint.category_id,
        priority: complaint.priority,
        ward_id: complaint.ward_id,
        title: complaint.title,
        description: complaint.description,
        created_at: complaint.created_at,
      }),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (response.ok) {
      const data = await response.json();
      if (data.success && data.prediction) {
        return {
          complaint_id: complaint.complaint_id,
          priority: complaint.priority,
          status: complaint.status,
          prediction: data.prediction,
        };
      }
    }
  } catch (_) {
    // Fall back to SLA due date
  }

  const slaTarget = SLA_HOURS[complaint.priority] || 96;
  const dueDate = calculateDueDate(complaint.priority, new Date(complaint.created_at));
  return {
    complaint_id: complaint.complaint_id,
    priority: complaint.priority,
    status: complaint.status,
    prediction: {
      estimated_hours: slaTarget,
      estimated_days: Math.round((slaTarget / 24) * 10) / 10,
      estimated_completion_date: dueDate.toISOString(),
      confidence: 'medium',
      sla_target_hours: slaTarget,
      model_type: 'SLA_Fallback',
      factors: [`SLA standard for ${complaint.priority} priority`],
    },
  };
}

module.exports = {
  VALID_TRANSITIONS,
  ADMIN_OVERRIDE_TRANSITIONS,
  calculateDueDate,
  checkStatusTransition,
  nextResolvedAt,
  createComplaint,
  listComplaints,
  getComplaint,
  getPublicDocket,
  getComplaintPhoto,
  getResolutionEstimate,
  updateStatus,
  assignComplaint,
  disputeComplaint,
  editComplaint,
  withdrawComplaint,
};

const {
  z, isBlank, positiveInt, optionalPositiveInt, boundedText, optionalText, optionalCoordinate,
  upperEnum, requireFields, pageNumber, pageLimit, idParam,
} = require('./common');

const PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
// WITHDRAWN is reached only through the citizen withdraw endpoint.
const STATUS_TARGETS = ['SUBMITTED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED', 'REJECTED'];
const ALL_STATUSES = [...STATUS_TARGETS, 'WITHDRAWN'];

const TITLE = boundedText(3, 200, 'Title must be between 3 and 200 characters.');
const DESCRIPTION = boundedText(5, 2000, 'Description must be between 5 and 2000 characters.');
const REFERENCE_ID = positiveInt('category_id and ward_id must be valid positive integers.');

const complaintIdParams = idParam('Invalid complaint ID. Must be a positive integer.');

const trackingCodeParams = z.object({
  code: z.string().trim().toUpperCase()
    .regex(/^[0-9A-F]{12}$/, 'Invalid tracking code. Use the 12-character code you received when filing.'),
});

const createComplaintBody = requireFields(
  ['title', 'description', 'category_id', 'ward_id'],
  'Title, description, category, and ward are required.'
).pipe(z.object({
  title: TITLE,
  description: DESCRIPTION,
  category_id: REFERENCE_ID,
  ward_id: REFERENCE_ID,
  location_text: optionalText(255),
  latitude: optionalCoordinate(90, 'Latitude must be a valid number between -90 and 90.'),
  longitude: optionalCoordinate(180, 'Longitude must be a valid number between -180 and 180.'),
  // Unknown or missing priorities fall back to MEDIUM (citizens cannot pick CRITICAL; see the service)
  priority: z.preprocess(
    (v) => (typeof v === 'string' && PRIORITIES.includes(v.trim().toUpperCase()) ? v.trim().toUpperCase() : 'MEDIUM'),
    z.enum(PRIORITIES)
  ),
}));

const listComplaintsQuery = z.object({
  page: pageNumber,
  limit: pageLimit(15, 100),
  status: upperEnum(ALL_STATUSES, `status must be one of ${ALL_STATUSES.join(', ')}.`).optional(),
  priority: upperEnum(PRIORITIES, `priority must be one of ${PRIORITIES.join(', ')}.`).optional(),
  category_id: optionalPositiveInt('category_id must be a positive integer.'),
  department_id: optionalPositiveInt('department_id must be a positive integer.'),
  ward_id: optionalPositiveInt('ward_id must be a positive integer.'),
  search: z.preprocess((v) => (isBlank(v) ? undefined : String(v).trim().slice(0, 200)), z.string().optional()),
  sort_by: z.string().optional(),
  sort_order: z.preprocess((v) => (typeof v === 'string' ? v.toUpperCase() : v), z.string().optional()),
  // Officers see their own queue unless they ask for everything they may view
  assigned: z.enum(['me', 'all']).optional(),
});

const updateStatusBody = z.object({
  status: z.any().superRefine((v, ctx) => {
    if (isBlank(v)) ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'Target status is required.' });
    else if (!STATUS_TARGETS.includes(v)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `Invalid status '${v}'. Allowed: ${STATUS_TARGETS.join(', ')}` });
    }
  }),
  remarks: optionalText(500),
});

const assignBody = z.object({
  department_id: optionalPositiveInt('Invalid department_id.'),
  assigned_officer_id: optionalPositiveInt('Invalid assigned_officer_id.'),
  priority: z.preprocess(
    (v) => (isBlank(v) ? undefined : v),
    upperEnum(PRIORITIES, 'priority must be one of LOW, MEDIUM, HIGH, CRITICAL.').optional()
  ),
  remarks: optionalText(500),
}).refine(
  (b) => b.department_id !== undefined || b.assigned_officer_id !== undefined,
  { message: 'At least one of department_id or assigned_officer_id is required.' }
);

const disputeBody = requireFields(['dispute_reason'], 'Dispute reason is required.').pipe(z.object({
  dispute_reason: boundedText(10, 500, 'Dispute reason must be between 10 and 500 characters.'),
}));

// Edits follow the same rules as filing; at least one field or a new photo is checked in the controller.
const editComplaintBody = z.object({
  title: z.preprocess((v) => (isBlank(v) ? undefined : v), TITLE.optional()),
  description: z.preprocess((v) => (isBlank(v) ? undefined : v), DESCRIPTION.optional()),
  location_text: z.preprocess((v) => (v === undefined ? undefined : v), optionalText(255).optional()),
});

module.exports = {
  PRIORITIES,
  STATUS_TARGETS,
  complaintIdParams,
  trackingCodeParams,
  createComplaintBody,
  listComplaintsQuery,
  updateStatusBody,
  assignBody,
  disputeBody,
  editComplaintBody,
};

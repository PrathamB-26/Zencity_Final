const {
  z, isBlank, positiveInt, boundedText, optionalText, upperEnum, requireFields, pageNumber, pageLimit, idParam,
} = require('./common');

// "Not given" stays undefined, an explicit null/'' clears the value, anything else must be a positive integer.
const nullablePositiveInt = (message) => z.preprocess(
  (v) => (v === null || v === '' ? null : v),
  z.union([z.null(), positiveInt(message)]).optional()
);

const categoryIdParams = idParam('Invalid category ID specified.');
const userIdParams = idParam('Invalid user ID. Must be a positive integer.');
const notificationIdParams = idParam('Invalid notification ID. Must be a positive integer.');

const CATEGORY_NAME = boundedText(2, 100, 'Category name must be between 2 and 100 characters.');
const CATEGORY_GROUP = boundedText(2, 50, 'Category group must be between 2 and 50 characters.');
const DEPT_REF = 'default_department_id must be a valid positive integer.';

const createCategoryBody = requireFields(['category_name', 'category_group'], 'Category name and group are required.').pipe(z.object({
  category_name: CATEGORY_NAME,
  category_group: CATEGORY_GROUP,
  description: optionalText(255),
  default_department_id: nullablePositiveInt(DEPT_REF),
}));

const updateCategoryBody = z.object({
  category_name: CATEGORY_NAME.optional(),
  category_group: CATEGORY_GROUP.optional(),
  description: optionalText(255).optional(),
  default_department_id: nullablePositiveInt(DEPT_REF),
});

const createDepartmentBody = requireFields(['department_name'], 'Department name is required.').pipe(z.object({
  department_name: boundedText(2, 100, 'Department name must be between 2 and 100 characters.'),
  description: z.preprocess((v) => (isBlank(v) ? '' : String(v).trim().slice(0, 1000)), z.string()),
}));

const coordinate = (limit, message) => z.preprocess(
  (v) => (isBlank(v) ? NaN : Number(v)),
  z.number().refine((n) => !Number.isNaN(n) && n >= -limit && n <= limit, message)
);

const createWardBody = requireFields(
  ['ward_name', 'zone', 'center_latitude', 'center_longitude'],
  'Ward name, zone, center_latitude, and center_longitude are required.'
).pipe(z.object({
  ward_name: boundedText(2, 100, 'Ward name must be between 2 and 100 characters.'),
  zone: boundedText(2, 50, 'Zone must be between 2 and 50 characters.'),
  center_latitude: coordinate(90, 'center_latitude must be a valid float between -90 and 90.'),
  center_longitude: coordinate(180, 'center_longitude must be a valid float between -180 and 180.'),
}));

const ROLES = ['CITIZEN', 'OFFICER', 'ADMIN'];

const listUsersQuery = z.object({
  role: upperEnum(ROLES, `Invalid role. Allowed roles: ${ROLES.join(', ')}`).optional(),
  search: z.preprocess((v) => (isBlank(v) ? undefined : String(v).trim().slice(0, 100)), z.string().optional()),
  page: pageNumber,
  limit: pageLimit(20, 100),
});

const listOfficersQuery = z.object({
  department_id: z.preprocess((v) => (isBlank(v) ? undefined : v), positiveInt('department_id must be a positive integer.').optional()),
});

const updateUserBody = z.object({
  is_active: z.preprocess(
    (v) => (v === 'true' ? true : v === 'false' ? false : v),
    z.boolean({ invalid_type_error: 'is_active must be true or false.' }).optional()
  ),
  role: z.enum(ROLES, { errorMap: () => ({ message: `Invalid role. Allowed roles: ${ROLES.join(', ')}` }) }).optional(),
  department_id: nullablePositiveInt('Invalid department_id. Must be a positive integer.'),
});

const createFeedbackBody = z.object({
  complaint_id: positiveInt('Valid complaint ID and rating (1-5) are required.'),
  rating: positiveInt('Valid complaint ID and rating (1-5) are required.')
    .refine((n) => n >= 1 && n <= 5, 'Valid complaint ID and rating (1-5) are required.'),
  comment: optionalText(1000),
});

module.exports = {
  categoryIdParams,
  userIdParams,
  notificationIdParams,
  createCategoryBody,
  updateCategoryBody,
  createDepartmentBody,
  createWardBody,
  listUsersQuery,
  listOfficersQuery,
  updateUserBody,
  createFeedbackBody,
};

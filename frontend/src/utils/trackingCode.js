// Public tracking codes are 12 hex characters issued when a complaint is filed
// (PostgreSQL column default, migration 011). Complaint numbers are short integers and
// only open for signed-in users with access.
export const TRACKING_CODE_REGEX = /^[0-9A-F]{12}$/;

export function normalizeTrackingCode(value) {
  return String(value || '').replace(/[\s#-]/g, '').toUpperCase();
}

export function isTrackingCode(value) {
  return TRACKING_CODE_REGEX.test(normalizeTrackingCode(value));
}

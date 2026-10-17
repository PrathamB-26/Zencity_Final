const { z } = require('zod');

// Shared zod building blocks. Request values arrive as strings (query, multipart) or
// JSON values, so these helpers accept both and normalise them.

const isBlank = (v) => v === undefined || v === null || (typeof v === 'string' && v.trim() === '');

// "12" or 12 -> 12; anything else fails with `message`.
const positiveInt = (message) => z.preprocess(
  (v) => (typeof v === 'number' ? String(v) : v),
  z.string({ invalid_type_error: message, required_error: message })
    .trim()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((n) => n > 0, message)
);

// Optional positive integer: blank, null and 0 mean "not given".
const optionalPositiveInt = (message) => z.preprocess(
  (v) => (isBlank(v) || v === 0 || v === '0' ? undefined : v),
  positiveInt(message).optional()
);

// Trimmed string whose length must fall within [min, max].
const boundedText = (min, max, message) => z.preprocess(
  (v) => (typeof v === 'number' ? String(v) : v),
  z.string({ invalid_type_error: message, required_error: message }).trim().min(min, message).max(max, message)
);

// Optional free text: trimmed, cut to `max`, blank becomes null.
const optionalText = (max) => z.preprocess(
  (v) => (isBlank(v) ? null : String(v).trim().slice(0, max)),
  z.string().nullable()
);

// Optional coordinate within [-limit, limit]; blank becomes null.
const optionalCoordinate = (limit, message) => z.preprocess(
  (v) => (isBlank(v) ? null : Number(v)),
  z.number({ invalid_type_error: message }).min(-limit, message).max(limit, message).refine((n) => !Number.isNaN(n), message).nullable()
);

// Upper-cases a value before checking it against an enum.
const upperEnum = (values, message) => z.preprocess(
  (v) => (typeof v === 'string' ? v.trim().toUpperCase() : v),
  z.enum(values, { errorMap: () => ({ message }) })
);

// Fails with `message` unless every listed field is present and non-blank.
const requireFields = (fields, message) => z.record(z.any()).superRefine((obj, ctx) => {
  if (fields.some((f) => isBlank(obj[f]))) ctx.addIssue({ code: z.ZodIssueCode.custom, message });
});

// Page/limit with the old forgiving behaviour: bad values fall back, limit is capped.
const pageNumber = z.preprocess((v) => Math.max(1, parseInt(v, 10) || 1), z.number());
const pageLimit = (fallback, max) => z.preprocess(
  (v) => Math.min(max, Math.max(1, parseInt(v, 10) || fallback)),
  z.number()
);

const idParam = (message) => z.object({ id: positiveInt(message) });

module.exports = {
  z,
  isBlank,
  positiveInt,
  optionalPositiveInt,
  boundedText,
  optionalText,
  optionalCoordinate,
  upperEnum,
  requireFields,
  pageNumber,
  pageLimit,
  idParam,
};

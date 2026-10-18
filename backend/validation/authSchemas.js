const { z, isBlank, boundedText, requireFields } = require('./common');

const EMAIL_MESSAGE = 'Please provide a valid email address.';

const email = z.preprocess(
  (v) => (typeof v === 'string' ? v.trim().toLowerCase() : v),
  z.string({ invalid_type_error: EMAIL_MESSAGE }).max(255, EMAIL_MESSAGE).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, EMAIL_MESSAGE)
);

const newPassword = z.string({ invalid_type_error: 'Password must be at least 8 characters long.' })
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password cannot exceed 128 characters.');

const registerBody = requireFields(['name', 'email', 'password'], 'Name, email, and password are required.').pipe(z.object({
  name: boundedText(2, 150, 'Name must be between 2 and 150 characters.'),
  email,
  password: newPassword,
  phone: z.preprocess(
    (v) => (isBlank(v) ? null : String(v).trim()),
    z.string().regex(/^[\d\s+\-().]{7,20}$/, 'Invalid phone number format.').nullable()
  ),
}));

const loginBody = requireFields(['email', 'password'], 'Email and password are required.').pipe(z.object({
  // Login does not reveal format rules; any non-matching email simply fails to sign in
  email: z.preprocess((v) => String(v).trim().toLowerCase(), z.string()),
  password: z.preprocess((v) => String(v), z.string().max(1024)),
}));

const forgotPasswordBody = requireFields(['email'], 'Email address is required.').pipe(z.object({ email }));

const resetPasswordBody = requireFields(['token', 'newPassword'], 'Token and new password are required.').pipe(z.object({
  token: z.string().max(512),
  newPassword,
}));

const PHONE = z.preprocess(
  (v) => (isBlank(v) ? null : String(v).trim()),
  z.string().regex(/^[\d\s+\-().]{7,20}$/, 'Invalid phone number format.').nullable()
);

// Profile edits: name and/or phone (an empty phone clears it)
const updateMeBody = z.object({
  name: boundedText(2, 150, 'Name must be between 2 and 150 characters.').optional(),
  phone: PHONE.optional(),
}).refine((b) => b.name !== undefined || b.phone !== undefined, { message: 'Provide a name or phone number to update.' });

const changePasswordBody = requireFields(['currentPassword', 'newPassword'], 'Current and new password are required.').pipe(z.object({
  currentPassword: z.preprocess((v) => String(v), z.string().max(1024)),
  newPassword,
})).refine((b) => b.currentPassword !== b.newPassword, { message: 'The new password must be different from the current one.' });

module.exports = { registerBody, loginBody, forgotPasswordBody, resetPasswordBody, updateMeBody, changePasswordBody };

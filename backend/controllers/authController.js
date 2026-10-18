const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { signToken } = require('../config/jwt');
const {
  revokeToken,
  revokeAllUserSessions,
  createPasswordResetToken,
  consumePasswordResetToken,
} = require('../services/tokenService');
const { isEmailConfigured, sendPasswordResetEmail } = require('../services/emailService');
const authCache = require('../services/authCache');

// Compared against when the email is unknown, so a miss costs the same bcrypt time as a
// wrong password and response timing does not reveal which emails have accounts.
const DUMMY_PASSWORD_HASH = bcrypt.hashSync('zencity-timing-equaliser', 10);

// Inputs arrive validated on req.valid.body (validation/authSchemas.js).

exports.register = async (req, res) => {
  const { name, email, phone, password } = req.valid.body;

  const existing = await db.query('SELECT user_id FROM users WHERE LOWER(email) = LOWER($1)', [email]);
  if (existing.rows.length > 0) {
    return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  // Role is strictly hardcoded to CITIZEN, is_active to true
  let user;
  try {
    const result = await db.query(
      `INSERT INTO users (name, email, phone, password_hash, role, is_active)
       VALUES ($1, $2, $3, $4, 'CITIZEN', true)
       RETURNING user_id, name, email, phone, role, created_at`,
      [name, email, phone, passwordHash]
    );
    user = result.rows[0];
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    throw err;
  }

  const token = signToken({ userId: user.user_id, role: user.role, email: user.email, name: user.name });
  res.status(201).json({ success: true, token, user });
};

exports.login = async (req, res) => {
  const { email, password } = req.valid.body;

  const result = await db.query(
    `SELECT u.user_id, u.name, u.email, u.phone, u.password_hash, u.role, u.department_id, u.is_active,
            d.department_name
     FROM users u
     LEFT JOIN departments d ON u.department_id = d.department_id
     WHERE LOWER(u.email) = $1`,
    [email]
  );
  const user = result.rows[0];

  // Always run one bcrypt comparison, and only reveal the deactivated state to someone
  // who knows the password, so neither timing nor messages enumerate accounts.
  const isMatch = await bcrypt.compare(password, user ? user.password_hash : DUMMY_PASSWORD_HASH);
  if (!user || !isMatch) {
    return res.status(401).json({ success: false, message: 'Email or password is incorrect.' });
  }
  if (!user.is_active) {
    return res.status(403).json({ success: false, message: 'Account is deactivated. Contact municipality administration.' });
  }

  const token = signToken({
    userId: user.user_id,
    role: user.role,
    email: user.email,
    name: user.name,
    departmentId: user.department_id,
  });

  res.json({
    success: true,
    token,
    user: {
      user_id: user.user_id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      department_id: user.department_id,
      department_name: user.department_name,
    },
  });
};

async function loadProfile(userId) {
  const result = await db.query(
    `SELECT u.user_id, u.name, u.email, u.phone, u.role, u.department_id, u.is_active, u.created_at,
            d.department_name
     FROM users u
     LEFT JOIN departments d ON u.department_id = d.department_id
     WHERE u.user_id = $1`,
    [userId]
  );
  return result.rows[0] || null;
}

exports.getMe = async (req, res) => {
  const user = await loadProfile(req.user.userId);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User profile not found.' });
  }
  res.json({ success: true, user });
};

// Users may change their own name and phone; email, role and department are admin-managed.
exports.updateMe = async (req, res) => {
  const { name, phone } = req.valid.body;
  const fields = {};
  if (name !== undefined) fields.name = name;
  if (phone !== undefined) fields.phone = phone;
  const keys = Object.keys(fields);
  await db.query(
    `UPDATE users SET ${keys.map((k, i) => `${k} = $${i + 2}`).join(', ')} WHERE user_id = $1`,
    [req.user.userId, ...keys.map((k) => fields[k])]
  );
  authCache.invalidateUser(req.user.userId);
  res.json({ success: true, message: 'Profile updated.', user: await loadProfile(req.user.userId) });
};

// Changing the password signs out every other session; this session gets a fresh token.
exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const result = await db.query('SELECT password_hash FROM users WHERE user_id = $1', [req.user.userId]);
  const row = result.rows[0];
  if (!row || !(await bcrypt.compare(currentPassword, row.password_hash))) {
    return res.status(422).json({ success: false, message: 'Your current password is incorrect.' });
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await db.query('UPDATE users SET password_hash = $1 WHERE user_id = $2', [passwordHash, req.user.userId]);
  await revokeAllUserSessions(req.user.userId);

  const token = signToken({
    userId: req.user.userId,
    role: req.user.role,
    email: req.user.email,
    name: req.user.name,
    departmentId: req.user.departmentId,
  });
  res.json({ success: true, message: 'Password changed. Other devices have been signed out.', token });
};

exports.logout = async (req, res) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  if (token) {
    const decoded = jwt.decode(token) || {};
    const expiresAt = decoded.exp
      ? new Date(decoded.exp * 1000)
      : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await revokeToken(token, req.user ? req.user.userId : decoded.userId || null, expiresAt);
  }
  res.json({ success: true, message: 'Successfully signed out. Session has been terminated.' });
};

exports.forgotPassword = async (req, res) => {
  const { email } = req.valid.body;

  // Fail closed in production when outbound email delivery is not configured
  if (process.env.NODE_ENV === 'production' && !isEmailConfigured()) {
    return res.status(503).json({
      success: false,
      message: 'Password reset service is not configured. Outbound email delivery is disabled in production.',
    });
  }

  const result = await db.query('SELECT user_id, email, is_active FROM users WHERE LOWER(email) = $1', [email]);
  const user = result.rows[0];

  // Generic truthful response prevents user enumeration
  const genericMessage = 'If an account with that email exists, password reset instructions have been dispatched.';
  if (!user || !user.is_active) {
    return res.json({ success: true, message: genericMessage });
  }

  // Unguessable single-use reset token (15-min TTL, stored only as a SHA-256 hash)
  const rawToken = await createPasswordResetToken(user, 15);
  const clientUrl = process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',')[0].trim() : 'http://localhost:5173';
  const resetLink = `${clientUrl}/reset-password?token=${rawToken}`;

  try {
    await sendPasswordResetEmail({ toEmail: user.email, resetLink, token: rawToken });
  } catch (err) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({ success: false, message: 'Password reset dispatch failed. Please try again later.' });
    }
  }

  const responsePayload = { success: true, message: genericMessage };
  // Provide reset token in non-production environments for automated testing and developer convenience
  if (process.env.NODE_ENV !== 'production') {
    responsePayload.resetToken = rawToken;
  }
  res.json(responsePayload);
};

exports.resetPassword = async (req, res) => {
  const { token, newPassword } = req.valid.body;

  const consumed = await consumePasswordResetToken(token);
  if (!consumed.valid) {
    return res.status(400).json({ success: false, message: consumed.reason || 'Invalid or expired password reset token.' });
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  const resUpdate = await db.query(
    'UPDATE users SET password_hash = $1 WHERE LOWER(email) = LOWER($2) RETURNING user_id',
    [passwordHash, consumed.email]
  );
  if (resUpdate.rows.length === 0) {
    return res.status(400).json({ success: false, message: 'User account not found.' });
  }

  // Invalidate all active sessions for this user issued before the reset
  await revokeAllUserSessions(resUpdate.rows[0].user_id);
  res.json({ success: true, message: 'Password has been successfully updated.' });
};

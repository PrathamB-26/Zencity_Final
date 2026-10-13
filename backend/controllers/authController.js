const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../config/db');
const { signToken, verifyToken } = require('../config/jwt');
const {
  revokeToken,
  revokeAllUserSessions,
  createPasswordResetToken,
  consumePasswordResetToken,
} = require('../services/tokenService');
const { isEmailConfigured, sendPasswordResetEmail } = require('../services/emailService');

exports.register = async (req, res) => {
  try {
    const { name, email, phone, password } = req.body;

    if (!name || !email || !password) {
      return res.status(422).json({ success: false, message: 'Name, email, and password are required.' });
    }

    const trimmedName = String(name).trim();
    if (trimmedName.length < 2 || trimmedName.length > 150) {
      return res.status(422).json({ success: false, message: 'Name must be between 2 and 150 characters.' });
    }

    const trimmedEmail = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmedEmail) || trimmedEmail.length > 255) {
      return res.status(422).json({ success: false, message: 'Please provide a valid email address.' });
    }

    if (typeof password !== 'string' || password.length < 8) {
      return res.status(422).json({ success: false, message: 'Password must be at least 8 characters long.' });
    }

    if (password.length > 128) {
      return res.status(422).json({ success: false, message: 'Password cannot exceed 128 characters.' });
    }

    let sanitizedPhone = null;
    if (phone) {
      const pStr = String(phone).trim();
      const phoneRegex = /^[\d\s+\-().]{7,20}$/;
      if (!phoneRegex.test(pStr)) {
        return res.status(422).json({ success: false, message: 'Invalid phone number format.' });
      }
      sanitizedPhone = pStr;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    if (db.isPostgresAvailable()) {
      // Check existing email
      const existing = await db.query('SELECT user_id FROM users WHERE LOWER(email) = LOWER($1)', [trimmedEmail]);
      if (existing.rows.length > 0) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      }

      // Role is strictly hardcoded to CITIZEN, is_active to true
      const result = await db.query(
        `INSERT INTO users (name, email, phone, password_hash, role, is_active)
         VALUES ($1, $2, $3, $4, 'CITIZEN', true)
         RETURNING user_id, name, email, phone, role, created_at`,
        [trimmedName, trimmedEmail, sanitizedPhone, passwordHash]
      );
      const user = result.rows[0];
      const token = signToken({
        userId: user.user_id,
        role: user.role,
        email: user.email,
        name: user.name,
      });
      return res.status(201).json({ success: true, token, user });
    } else {
      // Memory fallback
      const mDb = db.getMemoryDb();
      const existing = mDb.users.find((u) => u.email.toLowerCase() === trimmedEmail);
      if (existing) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      }

      const newUser = {
        user_id: mDb.users.length + 1,
        name: trimmedName,
        email: trimmedEmail,
        phone: sanitizedPhone,
        password_hash: passwordHash,
        role: 'CITIZEN',
        department_id: null,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      mDb.users.push(newUser);

      const token = signToken({
        userId: newUser.user_id,
        role: newUser.role,
        email: newUser.email,
        name: newUser.name,
      });
      return res.status(201).json({
        success: true,
        token,
        user: {
          user_id: newUser.user_id,
          name: newUser.name,
          email: newUser.email,
          phone: newUser.phone,
          role: newUser.role,
        },
      });
    }
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    console.error('Register error:', error);
    res.status(500).json({ success: false, message: 'Server error during registration.' });
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(422).json({ success: false, message: 'Email and password are required.' });
    }

    const trimmedEmail = String(email).trim().toLowerCase();
    let user = null;

    if (db.isPostgresAvailable()) {
      const result = await db.query(
        `SELECT u.user_id, u.name, u.email, u.phone, u.password_hash, u.role, u.department_id, u.is_active,
                d.department_name
         FROM users u
         LEFT JOIN departments d ON u.department_id = d.department_id
         WHERE LOWER(u.email) = $1`,
        [trimmedEmail]
      );
      user = result.rows[0];
    } else {
      const mDb = db.getMemoryDb();
      const found = mDb.users.find((u) => u.email.toLowerCase() === trimmedEmail);
      if (found) {
        const dept = mDb.departments.find((d) => d.department_id === found.department_id);
        user = { ...found, department_name: dept ? dept.department_name : null };
      }
    }

    if (!user) {
      return res.status(401).json({ success: false, message: 'Email or password is incorrect.' });
    }

    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Account is deactivated. Contact municipality administration.' });
    }

    // Compare bcrypt password
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Email or password is incorrect.' });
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
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, message: 'Server error during sign in.' });
  }
};

exports.getMe = async (req, res) => {
  try {
    const userId = req.user.userId;
    let user = null;

    if (db.isPostgresAvailable()) {
      const result = await db.query(
        `SELECT u.user_id, u.name, u.email, u.phone, u.role, u.department_id, u.is_active, u.created_at,
                d.department_name
         FROM users u
         LEFT JOIN departments d ON u.department_id = d.department_id
         WHERE u.user_id = $1`,
        [userId]
      );
      user = result.rows[0];
    } else {
      const mDb = db.getMemoryDb();
      const found = mDb.users.find((u) => u.user_id === userId);
      if (found) {
        const dept = mDb.departments.find((d) => d.department_id === found.department_id);
        user = { ...found, department_name: dept ? dept.department_name : null };
      }
    }

    if (!user) {
      return res.status(404).json({ success: false, message: 'User profile not found.' });
    }

    res.json({ success: true, user });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error retrieving profile.' });
  }
};

exports.logout = async (req, res) => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token) {
      let expiresAt = null;
      let userId = req.user ? req.user.userId : null;
      try {
        const decoded = jwt.decode(token);
        if (decoded) {
          if (decoded.exp) {
            expiresAt = new Date(decoded.exp * 1000);
          }
          if (!userId && decoded.userId) {
            userId = decoded.userId;
          }
        }
      } catch (decodeErr) {
        // Fallback gracefully
      }
      if (!expiresAt) {
        expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      }
      await revokeToken(token, userId, expiresAt);
    }
    res.json({ success: true, message: 'Successfully signed out. Session has been terminated.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server error during sign out.' });
  }
};

exports.forgotPassword = async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(422).json({ success: false, message: 'Email address is required.' });
  }

  const trimmedEmail = String(email).trim().toLowerCase();
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(trimmedEmail)) {
    return res.status(422).json({ success: false, message: 'Please provide a valid email address.' });
  }

  // Fail closed in production when outbound email delivery is not configured
  if (process.env.NODE_ENV === 'production' && !isEmailConfigured()) {
    return res.status(503).json({
      success: false,
      message: 'Password reset service is not configured. Outbound email delivery is disabled in production.',
    });
  }

  let user = null;
  if (db.isPostgresAvailable()) {
    const result = await db.query('SELECT user_id, email, is_active FROM users WHERE LOWER(email) = $1', [trimmedEmail]);
    user = result.rows[0];
  } else {
    const mDb = db.getMemoryDb();
    user = mDb.users.find((u) => u.email.toLowerCase() === trimmedEmail);
  }

  // Generic truthful response prevents user enumeration
  const genericMessage = 'If an account with that email exists, password reset instructions have been dispatched.';

  if (!user || !user.is_active) {
    // Return same message without revealing account existence
    return res.json({ success: true, message: genericMessage });
  }

  // Generate purpose-bound, unguessable single-use reset token (15-min TTL)
  const rawToken = await createPasswordResetToken(user, 15);
  // Also sign a purpose-bound JWT token for backward compatibility
  const jwtResetToken = signToken(
    { email: user.email.toLowerCase(), userId: user.user_id, purpose: 'password_reset' },
    { expiresIn: '15m' }
  );

  const clientUrl = process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',')[0].trim() : 'http://localhost:5173';
  const resetLink = `${clientUrl}/reset-password?token=${rawToken}`;

  try {
    await sendPasswordResetEmail({
      toEmail: user.email,
      resetLink,
      token: rawToken,
    });
  } catch (err) {
    if (process.env.NODE_ENV === 'production') {
      return res.status(503).json({
        success: false,
        message: 'Password reset dispatch failed. Please try again later.',
      });
    }
  }

  const responsePayload = {
    success: true,
    message: genericMessage,
  };

  // Provide reset token in non-production environments for automated testing and developer convenience
  if (process.env.NODE_ENV !== 'production') {
    responsePayload.resetToken = rawToken;
    responsePayload.jwtResetToken = jwtResetToken;
  }

  res.json(responsePayload);
};

exports.resetPassword = async (req, res) => {
  const { token, newPassword } = req.body;
  if (!token || !newPassword) {
    return res.status(422).json({ success: false, message: 'Token and new password are required.' });
  }

  if (typeof newPassword !== 'string' || newPassword.length < 8) {
    return res.status(422).json({ success: false, message: 'Password must be at least 8 characters long.' });
  }

  if (newPassword.length > 128) {
    return res.status(422).json({ success: false, message: 'Password cannot exceed 128 characters.' });
  }

  try {
    let emailToUpdate = null;
    let userIdToRevoke = null;

    // Check if token is a purpose-bound JWT reset token
    try {
      const decoded = verifyToken(token);
      if (decoded && decoded.purpose === 'password_reset' && decoded.email) {
        const consumed = await consumePasswordResetToken(token, decoded.email);
        if (!consumed.valid) {
          return res.status(400).json({ success: false, message: consumed.reason });
        }
        emailToUpdate = decoded.email.toLowerCase();
        userIdToRevoke = decoded.userId;
      }
    } catch (jwtErr) {
      // Not a JWT, check as raw hex reset token
    }

    if (!emailToUpdate) {
      const consumed = await consumePasswordResetToken(token);
      if (!consumed.valid) {
        return res.status(400).json({
          success: false,
          message: consumed.reason || 'Invalid or expired password reset token.',
        });
      }
      emailToUpdate = consumed.email;
      userIdToRevoke = consumed.userId;
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(newPassword, salt);

    if (db.isPostgresAvailable()) {
      const resUpdate = await db.query(
        'UPDATE users SET password_hash = $1 WHERE LOWER(email) = LOWER($2) RETURNING user_id',
        [passwordHash, emailToUpdate]
      );
      if (resUpdate.rows.length === 0) {
        return res.status(400).json({ success: false, message: 'User account not found.' });
      }
      userIdToRevoke = resUpdate.rows[0].user_id;
    } else {
      const mDb = db.getMemoryDb();
      const u = mDb.users.find((x) => x.email.toLowerCase() === emailToUpdate.toLowerCase());
      if (!u) {
        return res.status(400).json({ success: false, message: 'User account not found.' });
      }
      u.password_hash = passwordHash;
      userIdToRevoke = u.user_id;
    }

    // Invalidate all active sessions for this user issued before the reset
    if (userIdToRevoke) {
      await revokeAllUserSessions(userIdToRevoke);
    }

    res.json({ success: true, message: 'Password has been successfully updated.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(400).json({ success: false, message: 'Invalid or expired password reset token.' });
  }
};

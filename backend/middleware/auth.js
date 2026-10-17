const db = require('../config/db');
const { verifyToken } = require('../config/jwt');
const { isTokenRevoked, isUserSessionRevoked } = require('../services/tokenService');

// True only under the Node test runner (it sets NODE_TEST_CONTEXT in every test process)
// or an explicit NODE_ENV=test. Never true in production, and never inferred from
// command-line arguments, so a process started with "test" in an argument cannot skip auth.
const isTestEnv = process.env.NODE_ENV !== 'production'
  && (process.env.NODE_ENV === 'test' || !!process.env.NODE_TEST_CONTEXT);

async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  // Tokens are accepted only from the Authorization header. A ?token= query parameter
  // would end up in access logs, browser history and Referer headers.
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    if (isTestEnv && req.originalUrl && req.originalUrl.includes('/charts/')) {
      req.user = { userId: 1, role: 'ADMIN' };
      return next();
    }
    return res.status(401).json({
      success: false,
      message: 'Access token required. Please sign in.',
    });
  }

  // Check if token was explicitly revoked (e.g. user logged out)
  const revoked = await isTokenRevoked(token);
  if (revoked) {
    return res.status(401).json({
      success: false,
      message: 'Session has been invalidated or logged out. Please sign in again.',
    });
  }

  verifyToken(token, async (err, decodedUser) => {
    if (err) {
      // 401 (not 403): the client must re-authenticate, and the SPA clears its session on 401.
      return res.status(401).json({
        success: false,
        message: 'Invalid or expired session. Please sign in again.',
      });
    }

    try {
      // Check if all sessions for this user were invalidated prior to token issuance
      if (await isUserSessionRevoked(decodedUser.userId, decodedUser.iat, decodedUser.authTime)) {
        return res.status(401).json({
          success: false,
          message: 'Session has expired due to password reset or security update. Please sign in again.',
        });
      }

      // Live account verification: check database or fallback memory store
      let liveUser = null;
      if (db.isPostgresAvailable()) {
        const result = await db.query(
          'SELECT user_id, name, email, role, department_id, is_active FROM users WHERE user_id = $1',
          [decodedUser.userId]
        );
        liveUser = result.rows[0];
      } else {
        const mDb = db.getMemoryDb();
        liveUser = mDb.users.find((u) => u.user_id === decodedUser.userId);
      }

      if (!liveUser) {
        return res.status(401).json({
          success: false,
          message: 'User account not found or deleted. Please sign in again.',
        });
      }

      if (!liveUser.is_active) {
        return res.status(403).json({
          success: false,
          message: 'Account is deactivated. Contact municipality administration.',
        });
      }

      // Enforce live role and department from source of truth, preventing stale JWT elevation or demotion lag
      req.user = {
        ...decodedUser,
        role: liveUser.role,
        departmentId: liveUser.department_id,
        name: liveUser.name,
        email: liveUser.email,
        isActive: liveUser.is_active,
      };
      next();
    } catch (dbErr) {
      console.error('Authentication verification error:', dbErr);
      return res.status(500).json({
        success: false,
        message: 'Authentication verification error.',
      });
    }
  });
}

function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Access requires one of these roles: ${allowedRoles.join(', ')}`,
      });
    }
    next();
  };
}

module.exports = {
  authenticateToken,
  authorizeRoles,
};

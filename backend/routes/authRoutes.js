const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const schemas = require('../validation/authSchemas');

// Dedicated password reset limiter to defend against email flooding and token guessing
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.PASSWORD_RESET_RATE_LIMIT_MAX, 10) || 50,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.RATE_LIMIT_DISABLED === 'true',
  message: {
    success: false,
    message: 'Too many password reset requests from this IP. Please try again after 15 minutes.',
  },
});

// Dedicated registration limiter to prevent automated mass-account creation
const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: parseInt(process.env.REGISTER_RATE_LIMIT_MAX, 10) || 50,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.RATE_LIMIT_DISABLED === 'true',
  message: {
    success: false,
    message: 'Too many registration attempts from this IP. Please try again after 15 minutes.',
  },
});

router.post('/register', registerLimiter, validate({ body: schemas.registerBody }), asyncHandler(authController.register));
router.post('/login', validate({ body: schemas.loginBody }), asyncHandler(authController.login));
router.get('/me', authenticateToken, asyncHandler(authController.getMe));
router.patch('/me', authenticateToken, validate({ body: schemas.updateMeBody }), asyncHandler(authController.updateMe));
// Shares the reset limiter: both endpoints check passwords and invite guessing
router.post('/change-password', authenticateToken, passwordResetLimiter, validate({ body: schemas.changePasswordBody }), asyncHandler(authController.changePassword));
router.post('/logout', authenticateToken, asyncHandler(authController.logout));
router.post('/forgot-password', passwordResetLimiter, validate({ body: schemas.forgotPasswordBody }), asyncHandler(authController.forgotPassword));
router.post('/reset-password', passwordResetLimiter, validate({ body: schemas.resetPasswordBody }), asyncHandler(authController.resetPassword));

module.exports = router;

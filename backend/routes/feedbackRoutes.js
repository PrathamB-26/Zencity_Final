const express = require('express');
const router = express.Router();
const { authenticateToken } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const schemas = require('../validation/adminSchemas');
const feedbackController = require('../controllers/feedbackController');

router.post('/', authenticateToken, validate({ body: schemas.createFeedbackBody }), asyncHandler(feedbackController.createFeedback));

module.exports = router;
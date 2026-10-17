const express = require('express');
const router = express.Router();
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const schemas = require('../validation/adminSchemas');
const userController = require('../controllers/userController');

const updateUser = [
  authenticateToken, authorizeRoles('ADMIN'),
  validate({ params: schemas.userIdParams, body: schemas.updateUserBody }),
  asyncHandler(userController.updateUserStatus),
];

router.get('/', authenticateToken, authorizeRoles('ADMIN'), validate({ query: schemas.listUsersQuery }), asyncHandler(userController.listUsers));
router.get('/officers', authenticateToken, authorizeRoles('ADMIN', 'OFFICER'), validate({ query: schemas.listOfficersQuery }), asyncHandler(userController.listOfficers));
router.patch('/:id', ...updateUser);
router.patch('/:id/status', ...updateUser);

module.exports = router;
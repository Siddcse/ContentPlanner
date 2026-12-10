const express = require('express');
const router = express.Router();

const {
  register,
  login,
  logout,
  getMe,
  forgotPassword,
  resetPassword,
  inviteTeamMember,
  inviteClient,
  updateProfile,
  changePassword,
} = require('../controllers/authController');

const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  registerValidator,
  loginValidator,
} = require('../validators/authValidators');

// Public routes
router.post('/register', validate(registerValidator), register);
router.post('/login', validate(loginValidator), login);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

// Protected routes
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/password', protect, changePassword);

const { ADMIN_ROLES } = require('../constants/roles');

// Agency admin / super admin only
router.post('/invite-team', protect, authorize(...ADMIN_ROLES), inviteTeamMember);
router.post('/invite-client', protect, authorize(...ADMIN_ROLES), inviteClient);

module.exports = router;

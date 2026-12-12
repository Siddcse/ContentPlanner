const express = require('express');
const rateLimit = require('express-rate-limit');
const router = express.Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 30 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again later.',
  },
});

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
  uploadAvatar,
  getAvatar,
} = require('../controllers/authController');
const { avatarUpload } = require('../config/multer');
const ApiError = require('../utils/ApiError');

const { protect, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  registerValidator,
  loginValidator,
} = require('../validators/authValidators');

// Public routes
router.post('/register', validate(registerValidator), register);
router.post('/login', authLimiter, validate(loginValidator), login);
router.post('/forgot-password', authLimiter, forgotPassword);
router.post('/reset-password', authLimiter, resetPassword);

// Protected routes
router.post('/logout', protect, logout);
router.get('/me', protect, getMe);
router.put('/profile', protect, updateProfile);
router.put('/password', protect, changePassword);

const uploadAvatarFile = (req, res, next) =>
  avatarUpload.single('avatar')(req, res, (err) => {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
      return next(new ApiError('Avatar must be 2 MB or smaller', 400));
    }
    return next(err);
  });

router.post('/avatar', protect, uploadAvatarFile, uploadAvatar);
router.get('/avatar/:userId', getAvatar);

const { ADMIN_ROLES } = require('../constants/roles');

// Agency admin / super admin only
router.post('/invite-team', protect, authorize(...ADMIN_ROLES), inviteTeamMember);
router.post('/invite-client', protect, authorize(...ADMIN_ROLES), inviteClient);

module.exports = router;

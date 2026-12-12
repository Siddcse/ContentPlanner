const catchAsync = require('../utils/catchAsync');
const ApiError = require('../utils/ApiError');
const sendToken = require('../utils/sendToken');
const authService = require('../services/authService');

/**
 * @desc    Register a new agency + admin user
 * @route   POST /api/auth/register
 * @access  Public
 */
const register = catchAsync(async (req, res, next) => {
  const { user } = await authService.registerAgency(req.body);
  sendToken(user, 201, res);
});

/**
 * @desc    Login user
 * @route   POST /api/auth/login
 * @access  Public
 */
const login = catchAsync(async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return next(new ApiError('Please provide email and password', 400));
  }

  const user = await authService.loginUser(email, password);
  sendToken(user, 200, res);
});

/**
 * @desc    Logout user / clear cookie
 * @route   POST /api/auth/logout
 * @access  Private
 */
const logout = catchAsync(async (req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('token', 'none', {
    expires: new Date(Date.now() + 5 * 1000),
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
  });

  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
});

/**
 * @desc    Get current logged-in user
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = catchAsync(async (req, res, next) => {
  res.status(200).json({
    success: true,
    data: req.user,
  });
});

/**
 * @desc    Forgot password – generate reset token
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
const forgotPassword = catchAsync(async (req, res, next) => {
  const { email } = req.body;

  if (!email) {
    return next(new ApiError('Please provide an email', 400));
  }

  try {
    await authService.forgotPassword(email);
  } catch (err) {
    // Prevent account enumeration on unknown emails while preserving 400 validation errors
    if (err.statusCode !== 404) {
      return next(err);
    }
  }

  res.status(200).json({
    success: true,
    message: 'If an account with that email exists, a password reset link has been sent.',
  });
});

/**
 * @desc    Reset password using token
 * @route   POST /api/auth/reset-password
 * @access  Public
 */
const resetPassword = catchAsync(async (req, res, next) => {
  const { token, password } = req.body;

  if (!token || !password) {
    return next(new ApiError('Please provide token and new password', 400));
  }

  const user = await authService.resetPassword(token, password);
  sendToken(user, 200, res);
});

/**
 * @desc    Invite a team member to the agency
 * @route   POST /api/auth/invite-team
 * @access  Private (agency_admin)
 */
const inviteTeamMember = catchAsync(async (req, res, next) => {
  const user = await authService.inviteTeamMember(
    req.body,
    req.user.agencyId,
    req.user
  );

  res.status(201).json({
    success: true,
    data: user,
  });
});

/**
 * @desc    Invite a client user
 * @route   POST /api/auth/invite-client
 * @access  Private (agency_admin)
 */
const inviteClient = catchAsync(async (req, res, next) => {
  const user = await authService.inviteClient(
    req.body,
    req.user.agencyId,
    req.body.clientId
  );

  res.status(201).json({
    success: true,
    data: user,
  });
});

/**
 * @desc    Update current user profile
 * @route   PUT /api/auth/profile
 * @access  Private
 */
const updateProfile = catchAsync(async (req, res, next) => {
  const user = await authService.updateProfile(req.user._id, req.body);

  res.status(200).json({
    success: true,
    data: user,
  });
});

/**
 * @desc    Change current user password
 * @route   PUT /api/auth/password
 * @access  Private
 */
const changePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;
  await authService.changePassword(req.user._id, currentPassword, newPassword);

  res.status(200).json({
    success: true,
    message: 'Password updated successfully',
  });
});

/**
 * @desc    Upload current user's avatar (stored in the database)
 * @route   POST /api/auth/avatar
 * @access  Private
 */
const uploadAvatar = catchAsync(async (req, res, next) => {
  const user = await authService.uploadAvatar(req.user._id, req.file);

  res.status(200).json({
    success: true,
    data: user,
  });
});

/**
 * @desc    Serve a user's stored avatar image
 * @route   GET /api/auth/avatar/:userId
 * @access  Public (used by <img> tags, which cannot send the auth header)
 */
const getAvatar = catchAsync(async (req, res, next) => {
  const { data, mimeType } = await authService.getAvatar(req.params.userId);

  res.set('Content-Type', mimeType);
  res.set('Cache-Control', 'public, max-age=86400');
  res.set('X-Content-Type-Options', 'nosniff');
  res.send(data);
});

module.exports = {
  uploadAvatar,
  getAvatar,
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
};

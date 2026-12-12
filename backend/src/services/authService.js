const crypto = require('crypto');
const mongoose = require('mongoose');
const { User, Agency, Client } = require('../models');
const ApiError = require('../utils/ApiError');
const {
  sendEmail,
  buildInviteEmailHtml,
  buildResetPasswordHtml,
} = require('../utils/sendEmail');

/**
 * Register a new agency and its admin user.
 */
const registerAgency = async (data) => {
  const existingUser = await User.findOne({ email: data.email.toLowerCase() });
  if (existingUser) {
    throw new ApiError('An account with this email already exists', 400);
  }

  const agencyId = new mongoose.Types.ObjectId();

  // 1. Create the agency owner (super_admin) with pre-generated agencyId
  const user = await User.create({
    name: data.name,
    email: data.email,
    password: data.password,
    role: 'super_admin',
    agencyId,
  });

  try {
    // 2. Create the agency using the same _id
    const agency = await Agency.create({
      _id: agencyId,
      agencyName: data.agencyName,
      ownerId: user._id,
      email: data.email,
      phone: data.phone,
      website: data.website,
    });

    return { user, agency };
  } catch (err) {
    // Rollback user if agency creation fails
    await User.findByIdAndDelete(user._id);
    throw err;
  }
};

/**
 * Authenticate a user by email and password.
 */
const loginUser = async (email, password) => {
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    throw new ApiError('Invalid credentials', 401);
  }

  const isMatch = await user.matchPassword(password);

  if (!isMatch) {
    throw new ApiError('Invalid credentials', 401);
  }

  // Update last login timestamp
  user.lastLogin = Date.now();
  await user.save({ validateModifiedOnly: true });

  return user;
};

/**
 * Invite a team member to an agency.
 */
const inviteTeamMember = async (data, agencyId, invitingUser = null) => {
  const existingUser = await User.findOne({ email: data.email.toLowerCase() });
  if (existingUser) {
    throw new ApiError('A user with this email already exists', 400);
  }

  const allowedInviteRoles = ['agency_admin', 'manager', 'editor_designer'];
  const requestedRole = data.role || 'editor_designer';
  if (!allowedInviteRoles.includes(requestedRole)) {
    throw new ApiError('Invalid role for team invitation', 400);
  }
  if (requestedRole === 'agency_admin' && invitingUser?.role !== 'super_admin') {
    throw new ApiError('Only Super Admin can invite Admin users', 403);
  }

  const rawPassword = data.password || crypto.randomBytes(6).toString('hex');

  const user = await User.create({
    name: data.name,
    email: data.email,
    password: rawPassword,
    role: requestedRole,
    profession: data.profession ? data.profession.trim() : '',
    status: 'invited',
    agencyId,
  });

  const agency = await Agency.findById(agencyId).select('agencyName').lean();
  const loginUrl = `${process.env.CLIENT_URL || 'http://localhost:3000'}/login`;

  try {
    await sendEmail({
      to: user.email,
      subject: `You're invited to ${agency?.agencyName || 'SocialFlow'}`,
      text: `Hi ${user.name}, you've been invited to ${agency?.agencyName || 'SocialFlow'}. Sign in at ${loginUrl} with email ${user.email} and temporary password: ${rawPassword}`,
      html: buildInviteEmailHtml({
        name: user.name,
        email: user.email,
        password: rawPassword,
        roleLabel: 'Team Member',
        agencyName: agency?.agencyName,
        loginUrl,
      }),
    });
  } catch (err) {
    console.error('Failed to send team invite email:', err.message);
  }

  return user;
};

/**
 * Invite a client user to an agency.
 */
const inviteClient = async (data, agencyId, clientId) => {
  const existingUser = await User.findOne({ email: String(data.email || '').toLowerCase() });
  if (existingUser) {
    throw new ApiError('A user with this email already exists', 400);
  }

  if (clientId) {
    const clientDoc = await Client.findOne({ _id: clientId, agencyId }).select('_id').lean();
    if (!clientDoc) {
      throw new ApiError('Client not found in your agency', 404);
    }
  }

  const rawPassword = data.password || crypto.randomBytes(6).toString('hex');

  const user = await User.create({
    name: data.name,
    email: data.email,
    password: rawPassword,
    role: 'client',
    agencyId,
    clientId,
  });

  const agency = await Agency.findById(agencyId).select('agencyName').lean();
  const loginUrl = `${process.env.CLIENT_URL || 'http://localhost:3000'}/login`;

  try {
    await sendEmail({
      to: user.email,
      subject: `Your Client Portal access for ${agency?.agencyName || 'SocialFlow'}`,
      text: `Hi ${user.name}, access your Client Portal at ${loginUrl} with email ${user.email} and temporary password: ${rawPassword}`,
      html: buildInviteEmailHtml({
        name: user.name,
        email: user.email,
        password: rawPassword,
        roleLabel: 'Client Portal User',
        agencyName: agency?.agencyName,
        loginUrl,
      }),
    });
  } catch (err) {
    console.error('Failed to send client invite email:', err.message);
  }

  return user;
};

/**
 * Generate a password-reset token for the given email.
 */
const forgotPassword = async (email) => {
  if (typeof email !== 'string' || !email.trim()) {
    throw new ApiError('Please provide a valid email', 400);
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() });

  if (!user) {
    throw new ApiError('No user found with that email', 404);
  }

  // Generate token and store SHA-256 hash in DB
  const resetToken = crypto.randomBytes(20).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(resetToken).digest('hex');

  user.resetPasswordToken = hashedToken;
  user.resetPasswordExpire = Date.now() + 10 * 60 * 1000; // 10 minutes
  await user.save({ validateModifiedOnly: true });

  const resetUrl = `${process.env.CLIENT_URL || 'http://localhost:3000'}/reset-password?token=${resetToken}`;

  try {
    await sendEmail({
      to: user.email,
      subject: 'Reset your SocialFlow password',
      text: `Reset your SocialFlow password here (valid for 10 minutes): ${resetUrl}`,
      html: buildResetPasswordHtml({ name: user.name, resetUrl }),
    });
  } catch (err) {
    console.error('Failed to send reset password email:', err.message);
  }

  return resetToken;
};

/**
 * Reset password using a valid reset token.
 */
const resetPassword = async (token, newPassword) => {
  if (typeof token !== 'string' || !token.trim()) {
    throw new ApiError('Invalid or expired reset token', 400);
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    throw new ApiError('Password must be at least 6 characters', 400);
  }

  const hashedToken = crypto.createHash('sha256').update(token.trim()).digest('hex');
  const user = await User.findOne({
    resetPasswordToken: hashedToken,
    resetPasswordExpire: { $gt: Date.now() },
  });

  if (!user) {
    throw new ApiError('Invalid or expired reset token', 400);
  }

  user.password = newPassword;
  user.passwordChangedAt = new Date();
  user.resetPasswordToken = undefined;
  user.resetPasswordExpire = undefined;
  await user.save();

  return user;
};

const AVATAR_PATH_PREFIX = '/api/auth/avatar/';

// Magic-byte signatures so the stored type is based on file content, not the client MIME header.
const detectImageMime = (buffer) => {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
};

/**
 * Store an uploaded avatar image in the user document.
 */
const uploadAvatar = async (userId, file) => {
  if (!file || !file.buffer) {
    throw new ApiError('Please upload an image file', 400);
  }

  const mimeType = detectImageMime(file.buffer);
  if (!mimeType) {
    throw new ApiError('File content is not a valid JPG, PNG or WebP image', 400);
  }

  const user = await User.findByIdAndUpdate(
    userId,
    {
      avatarData: file.buffer,
      avatarMimeType: mimeType,
      avatar: `${AVATAR_PATH_PREFIX}${userId}?v=${Date.now()}`,
    },
    { new: true, runValidators: true }
  );

  if (!user) {
    throw new ApiError('User not found', 404);
  }

  return user;
};

/**
 * Read a stored avatar image.
 */
const getAvatar = async (userId) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw new ApiError('Avatar not found', 404);
  }

  const user = await User.findById(userId)
    .select('+avatarData +avatarMimeType')
    .lean();

  if (!user || !user.avatarData) {
    throw new ApiError('Avatar not found', 404);
  }

  return { data: user.avatarData, mimeType: user.avatarMimeType || 'application/octet-stream' };
};

/**
 * Update logged-in user's profile fields.
 */
const updateProfile = async (userId, data = {}) => {
  const updates = {};
  [
    'name',
    'phone',
    'avatar',
    'profession',
    'department',
    'location',
    'bio',
    'skills',
    'portfolioUrl',
  ].forEach((field) => {
    if (data[field] !== undefined) {
      updates[field] = data[field];
    }
  });

  // Removing or replacing a stored avatar with an external URL drops the stored image.
  if (updates.avatar !== undefined && !String(updates.avatar).startsWith(AVATAR_PATH_PREFIX)) {
    updates.$unset = { avatarData: '', avatarMimeType: '' };
  }

  const user = await User.findByIdAndUpdate(userId, updates, {
    new: true,
    runValidators: true,
  });

  if (!user) {
    throw new ApiError('User not found', 404);
  }

  return user;
};

/**
 * Change logged-in user's password after verifying current password.
 */
const changePassword = async (userId, currentPassword, newPassword) => {
  if (!currentPassword || !newPassword) {
    throw new ApiError('Please provide currentPassword and newPassword', 400);
  }
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    throw new ApiError('New password must be at least 6 characters', 400);
  }

  const user = await User.findById(userId).select('+password');

  if (!user) {
    throw new ApiError('User not found', 404);
  }

  const isMatch = await user.matchPassword(currentPassword);
  if (!isMatch) {
    throw new ApiError('Current password is incorrect', 400);
  }

  user.password = newPassword;
  user.passwordChangedAt = new Date();
  await user.save();

  return user;
};

module.exports = {
  registerAgency,
  loginUser,
  inviteTeamMember,
  inviteClient,
  forgotPassword,
  resetPassword,
  updateProfile,
  changePassword,
  uploadAvatar,
  getAvatar,
};

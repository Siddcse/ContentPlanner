const { SocialAccount, Client } = require('../models');
const ApiError = require('../utils/ApiError');
const { isAdminRole } = require('../constants/roles');

/**
 * Get social accounts for an agency, optionally filtered by clientId.
 */
const getSocialAccounts = async (agencyId, clientId, user = null) => {
  const query = { agencyId };

  if (user && !isAdminRole(user.role)) {
    const assignedClients = await Client.find({
      agencyId,
      assignedMembers: user._id,
      status: { $ne: 'archived' },
    })
      .select('_id')
      .lean();
    const assignedIds = assignedClients.map((c) => c._id.toString());
    if (clientId) {
      if (!assignedIds.includes(String(clientId))) {
        return [];
      }
      query.clientId = clientId;
    } else {
      query.clientId = { $in: assignedClients.map((c) => c._id) };
    }
  } else if (clientId) {
    query.clientId = clientId;
  }

  return SocialAccount.find(query).sort('-createdAt');
};

/**
 * Create a manual social account entry for a client in the agency.
 */
const createSocialAccount = async (data, agencyId) => {
  const client = await Client.findOne({ _id: data.clientId, agencyId });
  if (!client) {
    throw new ApiError('Client not found', 404);
  }

  const account = await SocialAccount.create({
    agencyId,
    clientId: data.clientId,
    platform: data.platform,
    accountName: data.accountName,
    username: data.username,
    profileImage: data.profileImage,
    connectionStatus: 'manual',
  });

  return account;
};

/**
 * Update a social account's display fields.
 */
const updateSocialAccount = async (id, data, agencyId) => {
  const updates = {};
  if (data.accountName !== undefined) updates.accountName = data.accountName;
  if (data.username !== undefined) updates.username = data.username;
  if (data.profileImage !== undefined) updates.profileImage = data.profileImage;

  const account = await SocialAccount.findOneAndUpdate(
    { _id: id, agencyId },
    updates,
    { new: true, runValidators: true }
  );

  if (!account) {
    throw new ApiError('Social account not found', 404);
  }

  return account;
};

/**
 * Delete a social account scoped to agency.
 */
const deleteSocialAccount = async (id, agencyId) => {
  const account = await SocialAccount.findOneAndDelete({ _id: id, agencyId });

  if (!account) {
    throw new ApiError('Social account not found', 404);
  }

  return account;
};

module.exports = {
  getSocialAccounts,
  createSocialAccount,
  updateSocialAccount,
  deleteSocialAccount,
};

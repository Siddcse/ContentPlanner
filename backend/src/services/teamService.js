const { User, Client } = require('../models');
const ApiError = require('../utils/ApiError');

/**
 * Get all team members (role: team_member) for an agency,
 * with their assigned clients attached.
 */
const getTeamMembers = async (agencyId) => {
  const members = await User.find({
    agencyId,
    role: 'team_member',
  })
    .select('-password')
    .sort('-createdAt')
    .lean();

  const clients = await Client.find({
    agencyId,
    status: { $ne: 'archived' },
  })
    .select('name companyName assignedMembers')
    .lean();

  return members.map((member) => {
    const memberId = member._id.toString();
    const assignedClients = clients
      .filter((client) =>
        (client.assignedMembers || []).some((id) => id.toString() === memberId)
      )
      .map(({ _id, name, companyName }) => ({ _id, name, companyName }));

    return {
      ...member,
      assignedClients,
    };
  });
};

/**
 * Update a team member's profile/status and optionally sync assigned clients.
 */
const updateTeamMember = async (id, data, agencyId, requestingUser = null) => {
  const member = await User.findOne({
    _id: id,
    agencyId,
    role: { $in: ['agency_admin', 'team_member'] },
  }).select('-password');

  if (!member) {
    throw new ApiError('Team member not found', 404);
  }

  const isSelf =
    requestingUser && requestingUser._id?.toString() === member._id.toString();

  if (data.currentWork !== undefined) {
    if (!isSelf) {
      throw new ApiError(
        'Only the team member can update their own current work',
        403
      );
    }
    member.currentWork = String(data.currentWork).trim();
    member.currentWorkUpdatedAt = new Date();
  }

  if (requestingUser?.role === 'team_member') {
    if (data.assignedWork !== undefined) {
      throw new ApiError('Only agency admin can assign work', 403);
    }
    if (!isSelf) {
      throw new ApiError('You can only update your own current work', 403);
    }
    await member.save();
    return member;
  }

  if (data.assignedWork !== undefined) {
    member.assignedWork = String(data.assignedWork).trim();
    member.assignedWorkAt = new Date();
  }

  if (data.name !== undefined) {
    member.name = data.name;
  }
  if (data.phone !== undefined) {
    member.phone = data.phone;
  }
  if (data.profession !== undefined) {
    member.profession = data.profession;
  }
  if (data.status !== undefined) {
    if (!['active', 'inactive'].includes(data.status)) {
      throw new ApiError('Status must be active or inactive', 400);
    }
    member.status = data.status;
  }

  await member.save();

  if (Array.isArray(data.assignedClientIds)) {
    await Client.updateMany(
      { agencyId, _id: { $nin: data.assignedClientIds } },
      { $pull: { assignedMembers: member._id } }
    );

    if (data.assignedClientIds.length > 0) {
      await Client.updateMany(
        { agencyId, _id: { $in: data.assignedClientIds } },
        { $addToSet: { assignedMembers: member._id } }
      );
    }
  }

  return member;
};

/**
 * Deactivate a team member by setting status to 'inactive'.
 * Prevents deactivating an agency_admin owner.
 */
const deactivateTeamMember = async (id, agencyId) => {
  const member = await User.findOne({
    _id: id,
    agencyId,
    role: { $in: ['agency_admin', 'team_member'] },
  }).select('-password');

  if (!member) {
    throw new ApiError('Team member not found', 404);
  }

  if (member.role === 'agency_admin') {
    throw new ApiError('Cannot deactivate agency admin owner', 400);
  }

  member.status = 'inactive';
  await member.save();

  return member;
};

/**
 * Permanently remove a team member and unassign them from all clients.
 * Prevents removing an agency_admin owner.
 */
const removeTeamMember = async (id, agencyId) => {
  const member = await User.findOne({
    _id: id,
    agencyId,
    role: { $in: ['agency_admin', 'team_member'] },
  }).select('-password');

  if (!member) {
    throw new ApiError('Team member not found', 404);
  }

  if (member.role === 'agency_admin') {
    throw new ApiError('Cannot remove agency admin owner', 400);
  }

  await Client.updateMany(
    { agencyId },
    { $pull: { assignedMembers: member._id } }
  );

  await User.findByIdAndDelete(member._id);

  return member;
};

module.exports = {
  getTeamMembers,
  updateTeamMember,
  deactivateTeamMember,
  removeTeamMember,
};

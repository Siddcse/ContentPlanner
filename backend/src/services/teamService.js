const { User, Client } = require('../models');
const ApiError = require('../utils/ApiError');
const { ROLES, AGENCY_ROLES, isAdminRole } = require('../constants/roles');

/**
 * Get all agency members for an agency,
 * with their assigned clients attached.
 */
const getTeamMembers = async (agencyId) => {
  const members = await User.find({
    agencyId,
    role: { $in: AGENCY_ROLES },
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
    role: { $in: AGENCY_ROLES },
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

  if (!isAdminRole(requestingUser?.role)) {
    if (data.assignedWork !== undefined) {
      throw new ApiError('Only agency admin can assign work', 403);
    }
    if (!isSelf) {
      throw new ApiError('You can only update your own current work', 403);
    }
    await member.save();
    return member;
  }

  // Admin (non-Super Admin) cannot modify Super Admin or other Admins
  if (
    requestingUser?.role === ROLES.AGENCY_ADMIN &&
    !isSelf &&
    (member.role === ROLES.SUPER_ADMIN || member.role === ROLES.AGENCY_ADMIN)
  ) {
    throw new ApiError('Only Super Admin can modify Admin or Super Admin accounts', 403);
  }

  if (data.role !== undefined && data.role !== member.role) {
    if (requestingUser?.role !== ROLES.SUPER_ADMIN) {
      if (![ROLES.MANAGER, ROLES.EDITOR_DESIGNER].includes(data.role)) {
        throw new ApiError('Only Super Admin can assign Admin roles', 403);
      }
    } else if (![ROLES.AGENCY_ADMIN, ROLES.MANAGER, ROLES.EDITOR_DESIGNER].includes(data.role)) {
      throw new ApiError('Invalid role selection', 400);
    }
    member.role = data.role;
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
const deactivateTeamMember = async (id, agencyId, requestingUser = null) => {
  const member = await User.findOne({
    _id: id,
    agencyId,
    role: { $in: AGENCY_ROLES },
  }).select('-password');

  if (!member) {
    throw new ApiError('Team member not found', 404);
  }

  if (member.role === ROLES.SUPER_ADMIN) {
    throw new ApiError('Cannot deactivate Super Admin owner', 400);
  }
  if (member.role === ROLES.AGENCY_ADMIN && requestingUser?.role !== ROLES.SUPER_ADMIN) {
    throw new ApiError('Only Super Admin can deactivate an Admin', 403);
  }

  member.status = 'inactive';
  await member.save();

  return member;
};

/**
 * Permanently remove a team member and unassign them from all clients.
 * Prevents removing a Super Admin owner.
 */
const removeTeamMember = async (id, agencyId, requestingUser = null) => {
  const member = await User.findOne({
    _id: id,
    agencyId,
    role: { $in: AGENCY_ROLES },
  }).select('-password');

  if (!member) {
    throw new ApiError('Team member not found', 404);
  }

  if (member.role === ROLES.SUPER_ADMIN) {
    throw new ApiError('Cannot remove Super Admin owner', 400);
  }
  if (member.role === ROLES.AGENCY_ADMIN && requestingUser?.role !== ROLES.SUPER_ADMIN) {
    throw new ApiError('Only Super Admin can remove an Admin', 403);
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

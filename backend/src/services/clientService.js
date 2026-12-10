const { Client, User } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');
const { isAdminRole } = require('../constants/roles');

/**
 * Get all clients for an agency.
 */
const getClients = async (agencyId, queryStr = {}, user = null) => {
  const baseFilter = { agencyId, status: { $ne: 'archived' } };
  if (user && !isAdminRole(user.role)) {
    baseFilter.assignedMembers = user._id;
  }

  const features = new ApiFeatures(
    Client.find(baseFilter).populate('assignedMembers', 'name email avatar role status'),
    queryStr
  )
    .search()
    .filter()
    .sort()
    .limitFields()
    .paginate();

  const clients = await features.query;
  const total = await Client.countDocuments(baseFilter);

  return { clients, pagination: { ...features.pagination, total } };
};

/**
 * Get a single client by ID, scoped to agency.
 */
const getClient = async (id, agencyId, user = null) => {
  const filter = { _id: id, agencyId };
  if (user && !isAdminRole(user.role)) {
    filter.assignedMembers = user._id;
  }

  const client = await Client.findOne(filter).populate(
    'assignedMembers',
    'name email avatar role status'
  );

  if (!client) {
    throw new ApiError('Client not found', 404);
  }

  return client;
};

/**
 * Create a new client.
 */
const createClient = async (data, agencyId) => {
  const client = await Client.create({ ...data, agencyId });
  return client;
};

const CLIENT_EDITABLE_FIELDS = [
  'name',
  'companyName',
  'email',
  'phone',
  'industry',
  'tg',
  'designer',
  'videoEditor',
  'smmLead',
  'website',
  'description',
  'logo',
  'brandColors',
  'assignedMembers',
  'socialPlatforms',
  'status',
];

const validateAssignedMembers = async (assignedMembers, agencyId) => {
  if (!Array.isArray(assignedMembers) || assignedMembers.length === 0) return;
  const uniqueIds = Array.from(new Set(assignedMembers.map(String)));
  const count = await User.countDocuments({
    _id: { $in: uniqueIds },
    agencyId,
    status: { $ne: 'inactive' },
  });
  if (count !== uniqueIds.length) {
    throw new ApiError('One or more assigned members do not belong to your agency', 400);
  }
};

/**
 * Update a client.
 */
const updateClient = async (id, data = {}, agencyId) => {
  const updates = {};
  for (const field of CLIENT_EDITABLE_FIELDS) {
    if (data[field] !== undefined) {
      updates[field] = data[field];
    }
  }

  if (updates.assignedMembers !== undefined) {
    await validateAssignedMembers(updates.assignedMembers, agencyId);
  }

  const client = await Client.findOneAndUpdate(
    { _id: id, agencyId },
    { $set: updates },
    { new: true, runValidators: true }
  );

  if (!client) {
    throw new ApiError('Client not found', 404);
  }

  return client;
};

/**
 * Soft-delete a client by setting status to 'archived'.
 */
const deleteClient = async (id, agencyId) => {
  const client = await Client.findOneAndUpdate(
    { _id: id, agencyId },
    { status: 'archived' },
    { new: true }
  );

  if (!client) {
    throw new ApiError('Client not found', 404);
  }

  return client;
};

module.exports = {
  getClients,
  getClient,
  createClient,
  updateClient,
  deleteClient,
};

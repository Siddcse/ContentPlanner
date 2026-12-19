const mongoose = require('mongoose');
const { Client, User } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');
const { isAdminRole } = require('../constants/roles');
const { detectImageMime, toImageBuffer } = require('../utils/imageHelper');
const { ensurePublicIds, resolveEntityObjectId } = require('../utils/publicId');

const CLIENT_LOGO_PATH_PREFIX = '/api/clients/';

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
  await ensurePublicIds(Client, clients, 'cl');

  return { clients, pagination: { ...features.pagination, total } };
};

/**
 * Get a single client by ID or opaque publicId, scoped to agency.
 */
const getClient = async (id, agencyId, user = null) => {
  const resolvedId = await resolveEntityObjectId(Client, id, agencyId, 'cl');
  if (!resolvedId) {
    throw new ApiError('Client not found', 404);
  }

  const filter = { _id: resolvedId, agencyId };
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

  if (!client.publicId) {
    await ensurePublicIds(Client, [client], 'cl');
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
  const resolvedId = await resolveEntityObjectId(Client, id, agencyId, 'cl');
  if (!resolvedId) {
    throw new ApiError('Client not found', 404);
  }

  const updates = {};
  for (const field of CLIENT_EDITABLE_FIELDS) {
    if (data[field] !== undefined) {
      updates[field] = data[field];
    }
  }

  if (updates.assignedMembers !== undefined) {
    await validateAssignedMembers(updates.assignedMembers, agencyId);
  }

  const updateOp = { $set: updates };
  // Removing or replacing a stored logo with an external URL drops the stored image.
  if (updates.logo !== undefined && !String(updates.logo).startsWith(CLIENT_LOGO_PATH_PREFIX)) {
    updateOp.$unset = { logoData: '', logoMimeType: '' };
  }

  const client = await Client.findOneAndUpdate(
    { _id: resolvedId, agencyId },
    updateOp,
    { new: true, runValidators: true }
  );

  if (!client) {
    throw new ApiError('Client not found', 404);
  }

  return client;
};

/**
 * Store an uploaded logo image in the client document.
 */
const uploadClientLogo = async (id, file, agencyId) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError('Client not found', 404);
  }
  if (!file || !file.buffer) {
    throw new ApiError('Please upload an image file', 400);
  }

  const mimeType = detectImageMime(file.buffer);
  if (!mimeType) {
    throw new ApiError('File content is not a valid JPG, PNG or WebP image', 400);
  }

  const client = await Client.findOneAndUpdate(
    { _id: id, agencyId },
    {
      logoData: file.buffer,
      logoMimeType: mimeType,
      logo: `${CLIENT_LOGO_PATH_PREFIX}${id}/logo?v=${Date.now()}`,
    },
    { new: true, runValidators: true }
  )
    .select('-logoData -logoMimeType')
    .populate('assignedMembers', 'name email avatar role status');

  if (!client) {
    throw new ApiError('Client not found', 404);
  }

  return client;
};

/**
 * Remove a client's stored logo image.
 */
const deleteClientLogo = async (id, agencyId) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError('Client not found', 404);
  }

  const client = await Client.findOneAndUpdate(
    { _id: id, agencyId },
    {
      $set: { logo: '' },
      $unset: { logoData: '', logoMimeType: '' },
    },
    { new: true, runValidators: true }
  )
    .select('-logoData -logoMimeType')
    .populate('assignedMembers', 'name email avatar role status');

  if (!client) {
    throw new ApiError('Client not found', 404);
  }

  return client;
};

/**
 * Read a client's stored logo image.
 */
const getClientLogo = async (id) => {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError('Logo not found', 404);
  }

  const client = await Client.findById(id)
    .select('+logoData +logoMimeType')
    .lean();

  const data = toImageBuffer(client?.logoData);
  if (!client || !data || data.length === 0) {
    throw new ApiError('Logo not found', 404);
  }

  return { data, mimeType: client.logoMimeType || 'application/octet-stream' };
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
  uploadClientLogo,
  deleteClientLogo,
  getClientLogo,
};

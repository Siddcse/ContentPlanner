const { Agency } = require('../models');
const ApiError = require('../utils/ApiError');

const ALLOWED_AGENCY_FIELDS = [
  'agencyName',
  'email',
  'phone',
  'website',
  'description',
  'address',
  'logo',
];

/**
 * Get agency details by ID.
 */
const getAgency = async (agencyId) => {
  const agency = await Agency.findById(agencyId);

  if (!agency) {
    throw new ApiError('Agency not found', 404);
  }

  return agency;
};

/**
 * Update agency settings.
 */
const updateAgency = async (agencyId, data = {}) => {
  const updates = {};
  ALLOWED_AGENCY_FIELDS.forEach((field) => {
    if (data[field] !== undefined) {
      updates[field] = data[field];
    }
  });

  const agency = await Agency.findByIdAndUpdate(agencyId, updates, {
    new: true,
    runValidators: true,
  });

  if (!agency) {
    throw new ApiError('Agency not found', 404);
  }

  return agency;
};

module.exports = {
  getAgency,
  updateAgency,
};

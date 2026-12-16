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
  'taskApprovalEnabled',
  'managerLiveTimelineEnabled',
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

/**
 * Get agency feature flags accessible to all agency roles.
 */
const getAgencyFeatures = async (agencyId) => {
  const agency = await Agency.findById(agencyId)
    .select('taskApprovalEnabled managerLiveTimelineEnabled')
    .lean();
  if (!agency) {
    throw new ApiError('Agency not found', 404);
  }
  return {
    taskApprovalEnabled: Boolean(agency.taskApprovalEnabled),
    managerLiveTimelineEnabled: Boolean(agency.managerLiveTimelineEnabled),
  };
};

module.exports = {
  getAgency,
  updateAgency,
  getAgencyFeatures,
};

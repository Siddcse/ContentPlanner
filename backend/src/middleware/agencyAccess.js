const { AGENCY_ROLES, ROLES } = require('../constants/roles');

const ALLOWED_AGENCY_ACCESS_ROLES = [...AGENCY_ROLES, ROLES.CLIENT];

/**
 * Ensure every request is scoped to the user's agency.
 */
const ensureAgencyAccess = (req, res, next) => {
  const { role, agencyId } = req.user;

  if (!agencyId) {
    return res.status(403).json({
      success: false,
      error: 'No agency associated with this user',
    });
  }

  // All valid roles resolve agencyId from the authenticated user
  if (ALLOWED_AGENCY_ACCESS_ROLES.includes(role)) {
    req.agencyId = req.user.agencyId;
  } else {
    return res.status(403).json({
      success: false,
      error: 'No agency associated with this user',
    });
  }

  next();
};

module.exports = { ensureAgencyAccess };

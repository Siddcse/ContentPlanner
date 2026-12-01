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

  // All roles resolve agencyId from the authenticated user
  if (role === 'agency_admin' || role === 'team_member' || role === 'client') {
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

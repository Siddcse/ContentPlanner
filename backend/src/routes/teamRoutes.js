const express = require('express');
const router = express.Router();

const teamController = require('../controllers/teamController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

const { ADMIN_ROLES, AGENCY_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router
  .route('/')
  .get(authorize(...AGENCY_ROLES), teamController.getTeamMembers);

router
  .route('/:id')
  .patch(authorize(...AGENCY_ROLES), teamController.updateTeamMember)
  .delete(authorize(...ADMIN_ROLES), teamController.deactivateTeamMember);

module.exports = router;

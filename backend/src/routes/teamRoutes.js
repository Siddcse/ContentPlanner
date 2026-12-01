const express = require('express');
const router = express.Router();

const teamController = require('../controllers/teamController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

router.use(protect, ensureAgencyAccess);

router
  .route('/')
  .get(authorize('agency_admin', 'team_member'), teamController.getTeamMembers);

router
  .route('/:id')
  .patch(authorize('agency_admin', 'team_member'), teamController.updateTeamMember)
  .delete(authorize('agency_admin', 'team_member'), teamController.deactivateTeamMember);

module.exports = router;

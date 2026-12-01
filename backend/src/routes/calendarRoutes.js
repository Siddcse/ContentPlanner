const express = require('express');
const router = express.Router();

const calendarController = require('../controllers/calendarController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

router.use(protect, ensureAgencyAccess);

router.get('/events', calendarController.getEvents);

router.patch(
  '/:postId/reschedule',
  authorize('agency_admin', 'team_member'),
  calendarController.reschedule
);

module.exports = router;

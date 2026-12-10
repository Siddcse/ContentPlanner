const express = require('express');
const router = express.Router();

const calendarController = require('../controllers/calendarController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

const { MANAGEMENT_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

router.get('/events', calendarController.getEvents);

router.patch(
  '/:postId/reschedule',
  authorize(...MANAGEMENT_ROLES),
  calendarController.reschedule
);

module.exports = router;

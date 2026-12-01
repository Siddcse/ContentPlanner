const express = require('express');
const router = express.Router();

const publishingController = require('../controllers/publishingController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

router.use(protect, ensureAgencyAccess, authorize('agency_admin', 'team_member'));

router.get('/', publishingController.getLogs);
router.post('/:postId/publish', publishingController.simulatePublish);
router.post('/:postId/schedule', publishingController.schedulePost);
router.post('/:postId/retry', publishingController.retryPublish);

module.exports = router;

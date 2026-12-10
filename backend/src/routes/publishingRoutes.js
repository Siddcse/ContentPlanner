const express = require('express');
const router = express.Router();

const publishingController = require('../controllers/publishingController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

const { MANAGEMENT_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess, authorize(...MANAGEMENT_ROLES));

router.get('/', publishingController.getLogs);
router.post('/:postId/publish', publishingController.simulatePublish);
router.post('/:postId/schedule', publishingController.schedulePost);
router.post('/:postId/retry', publishingController.retryPublish);

module.exports = router;

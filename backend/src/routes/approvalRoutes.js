const express = require('express');
const router = express.Router();

const approvalController = require('../controllers/approvalController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

router.use(protect, ensureAgencyAccess);

router.get('/', approvalController.getApprovals);

router.post(
  '/:postId/approve',
  authorize('client'),
  approvalController.approve
);

router.post(
  '/:postId/reject',
  authorize('client'),
  approvalController.reject
);

router.post(
  '/:postId/request-revision',
  authorize('client'),
  approvalController.requestRevision
);

module.exports = router;

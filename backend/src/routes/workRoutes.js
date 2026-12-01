const express = require('express');
const router = express.Router();

const workController = require('../controllers/workController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

router.use(protect, ensureAgencyAccess);

// Employee Workspace routes
router.get(
  '/my-tasks',
  authorize('team_member', 'agency_admin'),
  workController.getMyTasks
);

router.patch(
  '/tasks/:postId/status',
  authorize('team_member', 'agency_admin'),
  workController.updateTaskStatus
);

router.post(
  '/tasks/:postId/submit',
  authorize('team_member', 'agency_admin'),
  workController.submitTask
);

router.get(
  '/tasks/:postId/history',
  authorize('team_member', 'agency_admin'),
  workController.getTaskHistory
);

// Admin Work Monitoring routes
router.get(
  '/monitoring',
  authorize('agency_admin'),
  workController.getMonitoring
);

router.post(
  '/tasks/:postId/review',
  authorize('agency_admin'),
  workController.reviewTask
);

router.patch(
  '/tasks/:postId/assign',
  authorize('agency_admin'),
  workController.reassignTask
);

router.get(
  '/employees/:employeeId/history',
  authorize('agency_admin'),
  workController.getEmployeeHistory
);

module.exports = router;

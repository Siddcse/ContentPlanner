const express = require('express');
const router = express.Router();

const workController = require('../controllers/workController');
const { protect, authorize } = require('../middleware/auth');
const { ensureAgencyAccess } = require('../middleware/agencyAccess');

const { MANAGEMENT_ROLES, AGENCY_ROLES } = require('../constants/roles');

router.use(protect, ensureAgencyAccess);

// Employee Workspace routes
router.get(
  '/my-tasks',
  authorize(...AGENCY_ROLES),
  workController.getMyTasks
);

router.get(
  '/tasks',
  authorize(...AGENCY_ROLES),
  workController.getTasksDirectory
);

router.get(
  '/timesheet',
  authorize(...AGENCY_ROLES),
  workController.getTimesheet
);

router.patch(
  '/tasks/:postId/status',
  authorize(...AGENCY_ROLES),
  workController.updateTaskStatus
);

router.post(
  '/tasks/:postId/submit',
  authorize(...AGENCY_ROLES),
  workController.submitTask
);

router.post(
  '/tasks/:postId/timer',
  authorize(...AGENCY_ROLES),
  workController.controlTimer
);

router.post(
  '/my-timer',
  authorize(...AGENCY_ROLES),
  workController.controlMyTimer
);

router.get(
  '/tasks/:postId/history',
  authorize(...AGENCY_ROLES),
  workController.getTaskHistory
);

router.get(
  '/tasks/:postId/approval-history',
  authorize(...AGENCY_ROLES),
  workController.getTaskApprovalHistory
);

// Management Work Monitoring & Task Approvals routes
router.get(
  '/approvals',
  authorize(...MANAGEMENT_ROLES),
  workController.getTaskApprovals
);

router.get(
  '/monitoring',
  authorize(...MANAGEMENT_ROLES),
  workController.getMonitoring
);

router.get(
  '/live-feed',
  authorize(...MANAGEMENT_ROLES),
  workController.getLiveFeed
);

router.post(
  '/tasks/:postId/review',
  authorize(...MANAGEMENT_ROLES),
  workController.reviewTask
);

router.patch(
  '/tasks/:postId/assign',
  authorize(...MANAGEMENT_ROLES),
  workController.reassignTask
);

router.get(
  '/employees/:employeeId/history',
  authorize(...MANAGEMENT_ROLES),
  workController.getEmployeeHistory
);

module.exports = router;

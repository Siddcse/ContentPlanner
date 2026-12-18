const catchAsync = require('../utils/catchAsync');
const workService = require('../services/workService');

exports.getMyTasks = catchAsync(async (req, res) => {
  const data = await workService.getMyWorkspaceTasks(req.user, req.query);

  res.status(200).json({
    success: true,
    data,
  });
});

exports.updateTaskStatus = catchAsync(async (req, res) => {
  const post = await workService.updateTaskWork(
    req.params.postId,
    req.body,
    req.user
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

exports.submitTask = catchAsync(async (req, res) => {
  const post = await workService.submitTaskWork(
    req.params.postId,
    req.body,
    req.user
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

exports.getMonitoring = catchAsync(async (req, res) => {
  const data = await workService.getAdminMonitoring(req.user.agencyId, req.query, req.user);

  res.status(200).json({
    success: true,
    data,
  });
});

exports.reviewTask = catchAsync(async (req, res) => {
  const post = await workService.reviewTaskWork(
    req.params.postId,
    req.body,
    req.user
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

exports.reassignTask = catchAsync(async (req, res) => {
  const post = await workService.reassignTask(
    req.params.postId,
    req.body.assignedTo,
    req.user
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

exports.getTaskHistory = catchAsync(async (req, res) => {
  const history = await workService.getTaskHistory(req.params.postId, req.user);

  res.status(200).json({
    success: true,
    data: history,
  });
});

exports.getEmployeeHistory = catchAsync(async (req, res) => {
  const history = await workService.getEmployeeHistory(
    req.params.employeeId,
    req.user.agencyId
  );

  res.status(200).json({
    success: true,
    data: history,
  });
});

exports.controlTimer = catchAsync(async (req, res) => {
  const post = await workService.controlWorkTimer(
    req.params.postId,
    req.body.action,
    req.user
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

exports.controlMyTimer = catchAsync(async (req, res) => {
  const data = await workService.controlPersonalTimer(
    req.body.action,
    req.user,
    req.body.userId || null,
    req.body.currentWork || ''
  );

  res.status(200).json({
    success: true,
    data,
  });
});

exports.getTaskApprovalHistory = catchAsync(async (req, res) => {
  const data = await workService.getTaskApprovalHistory(req.params.postId, req.user);

  res.status(200).json({
    success: true,
    data,
  });
});

exports.getTaskApprovals = catchAsync(async (req, res) => {
  const data = await workService.getTaskApprovals(req.user, req.query);

  res.status(200).json({
    success: true,
    data,
  });
});

exports.getLiveFeed = catchAsync(async (req, res) => {
  const feed = await workService.getLiveActivityFeed(
    req.user.agencyId,
    req.user,
    req.query
  );

  res.status(200).json({
    success: true,
    data: feed,
  });
});

exports.getTasksDirectory = catchAsync(async (req, res) => {
  const data = await workService.getTasksDirectory(req.user, req.query);

  res.status(200).json({
    success: true,
    data,
  });
});

exports.getTimesheet = catchAsync(async (req, res) => {
  const data = await workService.getTimesheetLogs(req.user, req.query);

  res.status(200).json({
    success: true,
    data,
  });
});

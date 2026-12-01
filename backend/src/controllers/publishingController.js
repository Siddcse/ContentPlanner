const publishingService = require('../services/publishingService');
const catchAsync = require('../utils/catchAsync');

const getLogs = catchAsync(async (req, res) => {
  const { logs, pagination } = await publishingService.getPublishingLogs(
    req.user.agencyId,
    req.query
  );

  res.status(200).json({
    success: true,
    data: logs,
    pagination,
  });
});

const simulatePublish = catchAsync(async (req, res) => {
  const result = await publishingService.simulatePublish(
    req.params.postId,
    req.user.agencyId
  );

  res.status(200).json({
    success: true,
    data: result,
  });
});

const schedulePost = catchAsync(async (req, res) => {
  const { scheduledDate, scheduledTime } = req.body;
  const post = await publishingService.schedulePost(
    req.params.postId,
    scheduledDate,
    scheduledTime,
    req.user.agencyId
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

const retryPublish = catchAsync(async (req, res) => {
  const result = await publishingService.retryPublish(
    req.params.postId,
    req.user.agencyId
  );

  res.status(200).json({
    success: true,
    data: result,
  });
});

module.exports = {
  getLogs,
  simulatePublish,
  schedulePost,
  retryPublish,
};

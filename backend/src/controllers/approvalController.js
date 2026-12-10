const approvalService = require('../services/approvalService');
const catchAsync = require('../utils/catchAsync');

const getApprovals = catchAsync(async (req, res) => {
  const query = { ...req.query };

  if (req.user.role === 'client' && req.user.clientId) {
    query.clientId = req.user.clientId.toString();
  }

  const { approvals, pagination } = await approvalService.getApprovals(
    req.user.agencyId,
    query
  );

  res.status(200).json({
    success: true,
    data: approvals,
    pagination,
  });
});

const approve = catchAsync(async (req, res) => {
  const approval = await approvalService.approvePost(
    req.params.postId,
    req.user._id,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: approval,
  });
});

const reject = catchAsync(async (req, res) => {
  const approval = await approvalService.rejectPost(
    req.params.postId,
    req.user._id,
    req.body.feedback,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: approval,
  });
});

const requestRevision = catchAsync(async (req, res) => {
  const approval = await approvalService.requestRevision(
    req.params.postId,
    req.user._id,
    req.body.feedback,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: approval,
  });
});

module.exports = {
  getApprovals,
  approve,
  reject,
  requestRevision,
};

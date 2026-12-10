const commentService = require('../services/commentService');
const catchAsync = require('../utils/catchAsync');

const getComments = catchAsync(async (req, res) => {
  const comments = await commentService.getComments(
    req.params.postId,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: comments,
  });
});

const createComment = catchAsync(async (req, res) => {
  const comment = await commentService.createComment(
    req.body,
    req.params.postId,
    req.user._id,
    req.user.agencyId,
    req.user
  );

  res.status(201).json({
    success: true,
    data: comment,
  });
});

module.exports = {
  getComments,
  createComment,
};

const { Comment, Post } = require('../models');
const ApiError = require('../utils/ApiError');

/**
 * Get all comments for a post, scoped to agency.
 */
const getComments = async (postId, agencyId) => {
  // Verify post belongs to agency
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  const comments = await Comment.find({ postId, agencyId, parentCommentId: null })
    .populate('userId', 'name email avatar')
    .populate({
      path: 'replies',
      populate: { path: 'userId', select: 'name email avatar' },
    })
    .sort('createdAt');

  return comments;
};

/**
 * Create a comment on a post.
 */
const createComment = async (data, postId, userId, agencyId) => {
  // Verify post belongs to agency
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  const comment = await Comment.create({
    ...data,
    postId,
    userId,
    agencyId,
  });

  const populated = await comment.populate('userId', 'name email avatar');

  return populated;
};

module.exports = {
  getComments,
  createComment,
};

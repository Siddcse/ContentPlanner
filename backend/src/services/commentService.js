const { Comment, Post } = require('../models');
const ApiError = require('../utils/ApiError');

/**
 * Get all comments for a post, scoped to agency.
 */
const getComments = async (postId, agencyId, user = null) => {
  // Verify post belongs to agency
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  const isClient = user?.role === 'client';
  const commentFilter = { postId, agencyId, parentCommentId: null };
  if (isClient) {
    commentFilter.isInternal = { $ne: true };
  }

  const comments = await Comment.find(commentFilter)
    .populate('userId', 'name email avatar role')
    .populate({
      path: 'replies',
      ...(isClient ? { match: { isInternal: { $ne: true } } } : {}),
      populate: { path: 'userId', select: 'name email avatar role' },
    })
    .sort('createdAt');

  return comments;
};

/**
 * Create a comment on a post.
 */
const createComment = async (data, postId, userId, agencyId, user = null) => {
  // Verify post belongs to agency
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  const isClient = user?.role === 'client';
  const comment = await Comment.create({
    ...data,
    isInternal: isClient ? false : Boolean(data.isInternal),
    postId,
    userId,
    agencyId,
  });

  const populated = await comment.populate('userId', 'name email avatar role');

  return populated;
};

module.exports = {
  getComments,
  createComment,
};

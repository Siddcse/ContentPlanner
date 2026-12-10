const { Approval, Post, Notification } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');

const assertClientOwnsPost = (post, user) => {
  if (user && user.role === 'client') {
    if (!user.clientId || !post.clientId || String(post.clientId) !== String(user.clientId)) {
      throw new ApiError('Not authorized to review posts for another client', 403);
    }
  }
  const reviewableStatuses = ['pending_approval', 'revision_requested'];
  if (!reviewableStatuses.includes(post.status)) {
    throw new ApiError(`Post in '${post.status}' status cannot be reviewed`, 400);
  }
};

/**
 * Get all approvals for an agency (scoped to clientId when provided).
 */
const getApprovals = async (agencyId, queryStr = {}) => {
  const baseFilter = { agencyId };
  if (queryStr.clientId) {
    baseFilter.clientId = queryStr.clientId;
  }

  const features = new ApiFeatures(
    Approval.find(baseFilter)
      .populate('postId', 'title status')
      .populate('reviewedBy', 'name email')
      .populate('clientId', 'name'),
    queryStr
  )
    .filter()
    .sort()
    .limitFields()
    .paginate();

  const approvals = await features.query;
  const total = await Approval.countDocuments(baseFilter);

  return { approvals, pagination: { ...features.pagination, total } };
};

/**
 * Approve a post.
 */
const approvePost = async (postId, userId, agencyId, user = null) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }
  assertClientOwnsPost(post, user);

  const previousStatus = post.status;

  // Update post
  post.status = 'approved';
  post.approvalStatus = 'approved';
  await post.save();

  // Create approval record
  const approval = await Approval.create({
    agencyId,
    clientId: post.clientId,
    postId: post._id,
    reviewedBy: userId,
    action: 'approved',
    previousStatus,
    newStatus: 'approved',
  });

  // Create notification for the post creator
  await Notification.create({
    agencyId,
    recipientId: post.createdBy,
    senderId: userId,
    title: 'Post Approved',
    message: `Your post "${post.title}" has been approved.`,
    type: 'post_approved',
    relatedPostId: post._id,
    relatedClientId: post.clientId,
  });

  return approval;
};

/**
 * Reject a post.
 */
const rejectPost = async (postId, userId, feedback, agencyId, user = null) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }
  assertClientOwnsPost(post, user);

  const previousStatus = post.status;

  // Update post
  post.status = 'rejected';
  post.approvalStatus = 'rejected';
  await post.save();

  // Create approval record
  const approval = await Approval.create({
    agencyId,
    clientId: post.clientId,
    postId: post._id,
    reviewedBy: userId,
    action: 'rejected',
    feedback,
    previousStatus,
    newStatus: 'rejected',
  });

  // Create notification for the post creator
  await Notification.create({
    agencyId,
    recipientId: post.createdBy,
    senderId: userId,
    title: 'Post Rejected',
    message: `Your post "${post.title}" has been rejected.${feedback ? ` Feedback: ${feedback}` : ''}`,
    type: 'post_rejected',
    relatedPostId: post._id,
    relatedClientId: post.clientId,
  });

  return approval;
};

/**
 * Request revision on a post.
 */
const requestRevision = async (postId, userId, feedback, agencyId, user = null) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }
  assertClientOwnsPost(post, user);

  const previousStatus = post.status;

  // Update post
  post.status = 'revision_requested';
  post.approvalStatus = 'revision_requested';
  await post.save();

  // Create approval record
  const approval = await Approval.create({
    agencyId,
    clientId: post.clientId,
    postId: post._id,
    reviewedBy: userId,
    action: 'revision_requested',
    feedback,
    previousStatus,
    newStatus: 'revision_requested',
  });

  // Create notification for the post creator
  await Notification.create({
    agencyId,
    recipientId: post.createdBy,
    senderId: userId,
    title: 'Revision Requested',
    message: `Revision requested on your post "${post.title}".${feedback ? ` Feedback: ${feedback}` : ''}`,
    type: 'revision_requested',
    relatedPostId: post._id,
    relatedClientId: post.clientId,
  });

  return approval;
};

module.exports = {
  getApprovals,
  approvePost,
  rejectPost,
  requestRevision,
};

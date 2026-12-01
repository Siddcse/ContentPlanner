const { Approval, Post, Notification } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');

/**
 * Get all approvals for an agency.
 */
const getApprovals = async (agencyId, queryStr = {}) => {
  const features = new ApiFeatures(
    Approval.find({ agencyId })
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
  const total = await Approval.countDocuments({ agencyId });

  return { approvals, pagination: { ...features.pagination, total } };
};

/**
 * Approve a post.
 */
const approvePost = async (postId, userId, agencyId) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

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
const rejectPost = async (postId, userId, feedback, agencyId) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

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
const requestRevision = async (postId, userId, feedback, agencyId) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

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

const { PublishingLog, Post } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');
const notificationService = require('./notificationService');

/**
 * Get publishing logs for an agency.
 */
const getPublishingLogs = async (agencyId, queryStr = {}) => {
  const features = new ApiFeatures(
    PublishingLog.find({ agencyId })
      .populate('postId', 'title platforms status'),
    queryStr
  )
    .filter()
    .sort()
    .limitFields()
    .paginate();

  const logs = await features.query;
  const total = await PublishingLog.countDocuments({ agencyId });

  return { logs, pagination: { ...features.pagination, total } };
};

/**
 * Create a publishing log entry.
 */
const createPublishingLog = async (data) => {
  const log = await PublishingLog.create(data);
  return log;
};

/**
 * Simulate publishing a post – creates log and updates post status.
 */
const simulatePublish = async (postId, agencyId) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  // Create a log for each platform
  const logs = [];
  for (const platform of post.platforms) {
    const log = await PublishingLog.create({
      agencyId,
      postId: post._id,
      platform,
      status: 'published',
      publishedAt: new Date(),
      publishedUrl: `https://${platform}.com/post/${post._id}`,
    });
    logs.push(log);
  }

  // Update post status
  post.status = 'published';
  post.publishedAt = new Date();
  await post.save();

  if (post.createdBy) {
    try {
      await notificationService.createNotification({
        agencyId,
        recipientId: post.createdBy,
        title: 'Post Published',
        message: `"${post.title}" has been published.`,
        type: 'post_published',
        relatedPostId: post._id,
        relatedClientId: post.clientId,
      });
    } catch (err) {
      // Do not fail publishing if notification creation fails
    }
  }

  return { post, logs };
};

/**
 * Schedule a post for publishing at a future date/time.
 */
const schedulePost = async (postId, scheduledDate, scheduledTime, agencyId) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  if (!['approved', 'draft', 'scheduled'].includes(post.status)) {
    throw new ApiError(
      'Only draft, approved, or scheduled posts can be scheduled',
      400
    );
  }

  if (!scheduledDate) {
    throw new ApiError('Scheduled date is required', 400);
  }

  post.scheduledDate = new Date(scheduledDate);
  if (scheduledTime !== undefined) {
    post.scheduledTime = scheduledTime;
  }
  post.status = 'scheduled';
  await post.save();

  if (post.createdBy) {
    try {
      await notificationService.createNotification({
        agencyId,
        recipientId: post.createdBy,
        title: 'Post Scheduled',
        message: `"${post.title}" has been scheduled for publishing.`,
        type: 'post_scheduled',
        relatedPostId: post._id,
        relatedClientId: post.clientId,
      });
    } catch (err) {
      // Do not fail scheduling if notification creation fails
    }
  }

  return post;
};

/**
 * Retry publishing a failed or scheduled post.
 */
const retryPublish = async (postId, agencyId) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  if (!['failed', 'scheduled'].includes(post.status)) {
    throw new ApiError('Only failed or scheduled posts can be retried', 400);
  }

  return simulatePublish(postId, agencyId);
};

module.exports = {
  getPublishingLogs,
  createPublishingLog,
  simulatePublish,
  schedulePost,
  retryPublish,
};

const Post = require('../models/Post');
const publishingService = require('../services/publishingService');

const SCHEDULER_INTERVAL_MS = 60 * 1000;

/**
 * Start the background interval that publishes due scheduled posts.
 */
const startPublishScheduler = () => {
  const interval = setInterval(async () => {
    try {
      const duePosts = await Post.find({
        status: 'scheduled',
        isDeleted: { $ne: true },
        scheduledDate: { $lte: new Date() },
      }).limit(20);

      for (const post of duePosts) {
        try {
          await publishingService.simulatePublish(post._id, post.agencyId);
        } catch (err) {
          console.error(
            `Publish scheduler failed for post ${post._id}: ${err.message}`
          );
        }
      }
    } catch (err) {
      console.error(`Publish scheduler query error: ${err.message}`);
    }
  }, SCHEDULER_INTERVAL_MS);

  interval.unref();
  return interval;
};

module.exports = {
  startPublishScheduler,
};

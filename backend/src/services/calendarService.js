const { Post, Client } = require('../models');
const ApiError = require('../utils/ApiError');
const { ROLES, isWorkerRole } = require('../constants/roles');

/**
 * Get calendar events (posts with scheduledDate), filterable.
 */
const getCalendarEvents = async (agencyId, filters = {}, user = null) => {
  const query = { agencyId, isDeleted: { $ne: true }, scheduledDate: { $exists: true, $ne: null } };

  if (user?.role === ROLES.MANAGER) {
    const assignedClients = await Client.find({
      agencyId,
      assignedMembers: user._id,
      status: { $ne: 'archived' },
    })
      .select('_id')
      .lean();
    const clientIds = assignedClients.map((c) => c._id);
    query.$or = [
      { clientId: { $in: clientIds } },
      { assignedTo: user._id },
      { createdBy: user._id },
    ];
  } else if (isWorkerRole(user?.role)) {
    query.$or = [
      { assignedTo: user._id },
      { createdBy: user._id },
    ];
  }

  if (filters.clientId) {
    query.clientId = filters.clientId;
  }

  if (filters.platform) {
    query.platforms = filters.platform;
  }

  if (filters.status) {
    query.status = filters.status;
  } else {
    query.status = { $ne: 'cancelled' };
  }

  if (filters.startDate || filters.endDate) {
    const rangeStart = filters.startDate ? new Date(filters.startDate) : null;
    let rangeEnd = null;
    if (filters.endDate) {
      rangeEnd = new Date(filters.endDate);
    }

    if (rangeStart && rangeEnd) {
      query.$and = [
        { scheduledDate: { $lte: rangeEnd } },
        {
          $or: [
            { scheduledEndDate: { $gte: rangeStart } },
            { scheduledDate: { $gte: rangeStart } },
          ],
        },
      ];
    } else if (rangeStart) {
      query.$or = [
        { scheduledEndDate: { $gte: rangeStart } },
        { scheduledDate: { $gte: rangeStart } },
      ];
    } else if (rangeEnd) {
      query.scheduledDate = { $lte: rangeEnd };
    }
  }

  const events = await Post.find(query)
    .populate('clientId', 'name companyName')
    .populate('createdBy', 'name email')
    .populate('assignedTo', 'name email profession')
    .sort('scheduledDate');

  return events;
};

/**
 * Reschedule a post to a new date/time.
 */
const reschedulePost = async (postId, newDate, newTime, agencyId) => {
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  post.scheduledDate = new Date(newDate);
  if (newTime) {
    post.scheduledTime = newTime;
  }

  await post.save();
  return post;
};

module.exports = {
  getCalendarEvents,
  reschedulePost,
};

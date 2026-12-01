const mongoose = require('mongoose');
const { Post, Client, Approval, PublishingLog } = require('../models');

/**
 * Build an optional createdAt date range filter from query params.
 */
const buildDateFilter = (query = {}) => {
  const { startDate, endDate } = query;
  if (!startDate && !endDate) {
    return {};
  }

  const createdAt = {};
  if (startDate) {
    createdAt.$gte = new Date(startDate);
  }
  if (endDate) {
    const end = new Date(endDate);
    end.setUTCHours(23, 59, 59, 999);
    createdAt.$lte = end;
  }

  return { createdAt };
};

/**
 * Build an optional team_member scope for posts and clients.
 */
const buildEmployeeScope = async (agencyId, user) => {
  if (user?.role !== 'team_member') {
    return { postScope: {}, clientCountFilter: { agencyId, status: { $ne: 'archived' } } };
  }

  const assignedClients = await Client.find({
    agencyId,
    assignedMembers: user._id,
    status: { $ne: 'archived' },
  })
    .select('_id')
    .lean();

  const clientIds = assignedClients.map((c) => c._id);
  const userObjectId = new mongoose.Types.ObjectId(user._id);

  return {
    postScope: {
      $or: [
        { assignedTo: userObjectId },
        { createdBy: userObjectId },
        ...(clientIds.length > 0 ? [{ clientId: { $in: clientIds } }] : []),
      ],
    },
    clientCountFilter: {
      agencyId,
      assignedMembers: user._id,
      status: { $ne: 'archived' },
    },
  };
};

/**
 * Get overview report – aggregate counts, failed publishing count, and 6-month trend.
 */
const getOverview = async (agencyId, query = {}, user = null) => {
  const dateFilter = buildDateFilter(query);
  const agencyObjectId = new mongoose.Types.ObjectId(agencyId);
  const { postScope, clientCountFilter } = await buildEmployeeScope(agencyId, user);

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setUTCMonth(sixMonthsAgo.getUTCMonth() - 5);
  sixMonthsAgo.setUTCDate(1);
  sixMonthsAgo.setUTCHours(0, 0, 0, 0);

  const [
    postsByStatus,
    clientsCount,
    approvalsCount,
    failedPublishingCount,
    monthlyTrend,
  ] = await Promise.all([
    Post.aggregate([
      { $match: { agencyId: agencyObjectId, isDeleted: { $ne: true }, ...postScope, ...dateFilter } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Client.countDocuments(clientCountFilter),
    Approval.countDocuments({ agencyId, ...dateFilter }),
    PublishingLog.countDocuments({ agencyId, status: 'failed', ...dateFilter }),
    Post.aggregate([
      {
        $match: {
          agencyId: agencyObjectId,
          isDeleted: { $ne: true },
          ...postScope,
          createdAt: { $gte: sixMonthsAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          created: { $sum: 1 },
          published: {
            $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          _id: 0,
          month: '$_id',
          created: 1,
          published: 1,
        },
      },
      { $sort: { month: 1 } },
    ]),
  ]);

  // Convert postsByStatus array to object
  const postStats = {};
  postsByStatus.forEach((item) => {
    postStats[item._id] = item.count;
  });

  const totalPosts = Object.values(postStats).reduce((sum, c) => sum + c, 0);
  const publishedPosts = postStats.published || 0;
  const scheduledPosts = postStats.scheduled || 0;
  const draftPosts = postStats.draft || 0;
  const ideaPosts = postStats.idea || 0;
  const plannedPosts = postStats.planned || 0;
  const cancelledPosts = postStats.cancelled || 0;
  const pendingPosts =
    ideaPosts +
    plannedPosts +
    draftPosts +
    (postStats.pending_approval || 0) +
    (postStats.revision_requested || 0);
  const activeTotal = Math.max(totalPosts - cancelledPosts, 0);
  const completionRate =
    activeTotal > 0 ? Math.round((publishedPosts / activeTotal) * 100) : 0;

  return {
    posts: postStats,
    totalPosts,
    totalPlannedPosts: totalPosts,
    publishedPosts,
    pendingPosts,
    scheduledPosts,
    draftPosts,
    ideaPosts,
    plannedPosts,
    cancelledPosts,
    completionRate,
    clientsCount,
    approvalsCount,
    failedPublishingCount,
    monthlyTrend,
  };
};

/**
 * Get per-client report with post counts.
 */
const getClientReport = async (agencyId, query = {}, user = null) => {
  const dateFilter = buildDateFilter(query);
  const { postScope } = await buildEmployeeScope(agencyId, user);

  const report = await Post.aggregate([
    { $match: { agencyId: new mongoose.Types.ObjectId(agencyId), isDeleted: { $ne: true }, ...postScope, ...dateFilter } },
    {
      $group: {
        _id: '$clientId',
        totalPosts: { $sum: 1 },
        approvedPosts: {
          $sum: { $cond: [{ $eq: ['$status', 'approved'] }, 1, 0] },
        },
        scheduledPosts: {
          $sum: { $cond: [{ $eq: ['$status', 'scheduled'] }, 1, 0] },
        },
        publishedPosts: {
          $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] },
        },
      },
    },
    {
      $lookup: {
        from: 'clients',
        localField: '_id',
        foreignField: '_id',
        as: 'client',
      },
    },
    { $unwind: '$client' },
    {
      $project: {
        _id: 0,
        clientId: '$_id',
        clientName: '$client.name',
        companyName: '$client.companyName',
        totalPosts: 1,
        approvedPosts: 1,
        scheduledPosts: 1,
        publishedPosts: 1,
      },
    },
    { $sort: { totalPosts: -1 } },
  ]);

  return report;
};

/**
 * Get per-platform report with post counts.
 */
const getPlatformReport = async (agencyId, query = {}, user = null) => {
  const dateFilter = buildDateFilter(query);
  const { postScope } = await buildEmployeeScope(agencyId, user);

  const report = await Post.aggregate([
    { $match: { agencyId: new mongoose.Types.ObjectId(agencyId), isDeleted: { $ne: true }, ...postScope, ...dateFilter } },
    { $unwind: '$platforms' },
    {
      $group: {
        _id: '$platforms',
        totalPosts: { $sum: 1 },
        publishedPosts: {
          $sum: { $cond: [{ $eq: ['$status', 'published'] }, 1, 0] },
        },
        scheduledPosts: {
          $sum: { $cond: [{ $eq: ['$status', 'scheduled'] }, 1, 0] },
        },
        pendingPosts: {
          $sum: {
            $cond: [
              { $in: ['$status', ['idea', 'planned', 'draft', 'pending_approval', 'revision_requested']] },
              1,
              0,
            ],
          },
        },
      },
    },
    {
      $project: {
        _id: 0,
        platform: '$_id',
        totalPosts: 1,
        publishedPosts: 1,
        scheduledPosts: 1,
        pendingPosts: 1,
      },
    },
    { $sort: { totalPosts: -1 } },
  ]);

  return report;
};

module.exports = {
  getOverview,
  getClientReport,
  getPlatformReport,
};

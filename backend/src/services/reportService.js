const mongoose = require('mongoose');
const { Post, Client, Approval, PublishingLog } = require('../models');
const { resolveEntityObjectId } = require('../utils/publicId');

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
 * Build a post date range filter supporting scheduledDate/deadline (with createdAt fallback).
 */
const buildPostDateFilter = (query = {}) => {
  const { startDate, endDate, dateField } = query;
  if (!startDate && !endDate) {
    return {};
  }

  const range = {};
  if (startDate) {
    range.$gte = new Date(startDate);
  }
  if (endDate) {
    const end = new Date(endDate);
    end.setUTCHours(23, 59, 59, 999);
    range.$lte = end;
  }

  if (dateField === 'scheduled') {
    return {
      $or: [
        { scheduledDate: range },
        { scheduledDate: null, deadline: range },
        { scheduledDate: null, deadline: null, createdAt: range },
      ],
    };
  }

  return { createdAt: range };
};

const { ROLES, isAdminRole, isWorkerRole } = require('../constants/roles');

// Legacy rows may carry stage="Posted" before status/workStatus were
// synced to published/approved — count them as published/completed too.
const POSTED_STAGE_COND = {
  $regexMatch: {
    input: { $ifNull: ['$stage', ''] },
    regex: '^\\s*posted\\s*$',
    options: 'i',
  },
};
const PUBLISHED_COND = {
  $or: [{ $eq: ['$status', 'published'] }, POSTED_STAGE_COND],
};
const notPosted = { $not: POSTED_STAGE_COND };

const parseObjectId = (value) =>
  value && mongoose.Types.ObjectId.isValid(value)
    ? new mongoose.Types.ObjectId(value)
    : null;

/**
 * Build an optional manager or worker scope for posts and clients.
 */
const buildEmployeeScope = async (agencyId, user) => {
  if (!user || isAdminRole(user.role)) {
    return { postScope: {}, clientCountFilter: { agencyId, status: { $ne: 'archived' } } };
  }

  const assignedClients = await Client.find({
    agencyId,
    assignedMembers: user._id,
    status: { $ne: 'archived' },
  })
    .select('_id')
    .lean();

  const clientIds = assignedClients.map((c) => new mongoose.Types.ObjectId(c._id));
  const userObjectId = new mongoose.Types.ObjectId(user._id);

  if (user.role === ROLES.MANAGER) {
    return {
      postScope: {
        $or: [
          { clientId: { $in: clientIds } },
          { assignedTo: userObjectId },
          { createdBy: userObjectId },
        ],
      },
      clientCountFilter: {
        agencyId,
        assignedMembers: user._id,
        status: { $ne: 'archived' },
      },
    };
  }

  return {
    postScope: {
      $or: [
        { assignedTo: userObjectId },
        { createdBy: userObjectId },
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
  const postDateFilter = buildPostDateFilter(query);
  const agencyObjectId = new mongoose.Types.ObjectId(agencyId);
  const resolvedClientId = query.clientId
    ? await resolveEntityObjectId(Client, query.clientId, agencyId, 'cl')
    : null;
  const clientObjectId = resolvedClientId ? new mongoose.Types.ObjectId(resolvedClientId) : null;
  const { postScope, clientCountFilter } = await buildEmployeeScope(agencyId, user);

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setUTCMonth(sixMonthsAgo.getUTCMonth() - 5);
  sixMonthsAgo.setUTCDate(1);
  sixMonthsAgo.setUTCHours(0, 0, 0, 0);

  const andFilters = [];
  if (Object.keys(postScope).length > 0) andFilters.push(postScope);
  if (Object.keys(postDateFilter).length > 0) andFilters.push(postDateFilter);
  if (clientObjectId) andFilters.push({ clientId: clientObjectId });

  const postMatch = {
    agencyId: agencyObjectId,
    isDeleted: { $ne: true },
    ...(andFilters.length > 0 ? { $and: andFilters } : {}),
  };

  const [
    postsByStatus,
    clientsCount,
    approvalsCount,
    failedPublishingCount,
    monthlyTrend,
    employeeWork,
  ] = await Promise.all([
    Post.aggregate([
      { $match: postMatch },
      {
        $group: {
          _id: { $cond: [POSTED_STAGE_COND, 'published', '$status'] },
          count: { $sum: 1 },
        },
      },
    ]),
    Client.countDocuments(
      clientObjectId ? { ...clientCountFilter, _id: clientObjectId } : clientCountFilter
    ),
    Approval.countDocuments({
      agencyId,
      ...(clientObjectId ? { clientId: clientObjectId } : {}),
      ...dateFilter,
    }),
    PublishingLog.countDocuments({ agencyId, status: 'failed', ...dateFilter }),
    Post.aggregate([
      {
        $match: {
          agencyId: agencyObjectId,
          isDeleted: { $ne: true },
          ...(clientObjectId ? { clientId: clientObjectId } : {}),
          ...postScope,
          createdAt: { $gte: sixMonthsAgo },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } },
          created: { $sum: 1 },
          published: {
            $sum: { $cond: [PUBLISHED_COND, 1, 0] },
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
    Post.aggregate([
      {
        $match: {
          ...postMatch,
          assignedTo: isWorkerRole(user?.role)
            ? new mongoose.Types.ObjectId(user._id)
            : { $ne: null },
        },
      },
      {
        $group: {
          _id: '$assignedTo',
          total: { $sum: 1 },
          pending: {
            $sum: {
              $cond: [
                { $and: [{ $eq: [{ $ifNull: ['$workStatus', 'pending'] }, 'pending'] }, notPosted] },
                1,
                0,
              ],
            },
          },
          inProgress: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$workStatus', 'in_progress'] }, notPosted] },
                1,
                0,
              ],
            },
          },
          submitted: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$workStatus', 'submitted'] }, notPosted] },
                1,
                0,
              ],
            },
          },
          approved: {
            $sum: {
              $cond: [
                { $or: [{ $eq: ['$workStatus', 'approved'] }, POSTED_STAGE_COND] },
                1,
                0,
              ],
            },
          },
          changesRequested: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ['$workStatus', 'changes_requested'] }, notPosted] },
                1,
                0,
              ],
            },
          },
        },
      },
      {
        $lookup: {
          from: 'users',
          localField: '_id',
          foreignField: '_id',
          as: 'employee',
        },
      },
      { $unwind: '$employee' },
      {
        $project: {
          _id: 0,
          employeeId: '$_id',
          name: '$employee.name',
          profession: '$employee.profession',
          total: 1,
          pending: 1,
          inProgress: 1,
          submitted: 1,
          approved: 1,
          changesRequested: 1,
        },
      },
      { $sort: { total: -1 } },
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
    employeeWork,
  };
};

/**
 * Get per-client report with post counts.
 */
const getClientReport = async (agencyId, query = {}, user = null) => {
  const dateFilter = buildDateFilter(query);
  const clientObjectId = parseObjectId(query.clientId);
  const { postScope } = await buildEmployeeScope(agencyId, user);

  const report = await Post.aggregate([
    {
      $match: {
        agencyId: new mongoose.Types.ObjectId(agencyId),
        isDeleted: { $ne: true },
        ...(clientObjectId ? { clientId: clientObjectId } : {}),
        ...postScope,
        ...dateFilter,
      },
    },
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
          $sum: { $cond: [PUBLISHED_COND, 1, 0] },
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
  const dateFilter = buildPostDateFilter(query);
  const clientObjectId = parseObjectId(query.clientId);
  const { postScope } = await buildEmployeeScope(agencyId, user);
  const andFilters = [];
  if (Object.keys(postScope).length > 0) andFilters.push(postScope);
  if (Object.keys(dateFilter).length > 0) andFilters.push(dateFilter);
  if (clientObjectId) andFilters.push({ clientId: clientObjectId });

  const report = await Post.aggregate([
    {
      $match: {
        agencyId: new mongoose.Types.ObjectId(agencyId),
        isDeleted: { $ne: true },
        ...(andFilters.length > 0 ? { $and: andFilters } : {}),
      },
    },
    { $unwind: '$platforms' },
    {
      $group: {
        _id: '$platforms',
        totalPosts: { $sum: 1 },
        publishedPosts: {
          $sum: { $cond: [PUBLISHED_COND, 1, 0] },
        },
        scheduledPosts: {
          $sum: {
            $cond: [
              { $and: [{ $eq: ['$status', 'scheduled'] }, notPosted] },
              1,
              0,
            ],
          },
        },
        pendingPosts: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $in: ['$status', ['idea', 'planned', 'draft', 'pending_approval', 'revision_requested']] },
                  notPosted,
                ],
              },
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

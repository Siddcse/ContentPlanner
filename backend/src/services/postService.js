const { Post, Client, User, WorkActivity } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');
const { ROLES, AGENCY_ROLES, isWorkerRole } = require('../constants/roles');
const { emitToAgency } = require('../sockets/socket');
const {
  isPostedStage,
  applyStageCompletionSync,
} = require('../utils/postStage');

const emitPlannerActivity = (agencyId, payload) => {
  try {
    emitToAgency(agencyId, 'planner:activity', {
      ...payload,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Socket.io may not be initialized in isolated script/test runs
  }
};

const TRACKED_PLAN_FIELDS = [
  { key: 'title', label: 'Task Title' },
  { key: 'clientId', label: 'Client' },
  { key: 'assignedTo', label: 'Assigned Employee' },
  { key: 'goLiveDate', label: 'Go-Live Date' },
  { key: 'scheduledDate', label: 'Scheduled Date' },
  { key: 'category', label: 'Content Category' },
  { key: 'platforms', label: 'Platforms' },
  { key: 'contentFormat', label: 'Content Format' },
  { key: 'workStatus', label: 'Work Status' },
  { key: 'contentCopy', label: 'Caption / Copy' },
  { key: 'workNotes', label: 'Work Notes' },
  { key: 'media', label: 'Media Attachments' },
  { key: 'status', label: 'Content Status' },
  { key: 'approvalStatus', label: 'Approval Status' },
];

const normalizeComparable = (val) => {
  if (val === undefined || val === null) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (Array.isArray(val)) {
    return JSON.stringify(
      val.map((item) => (item && typeof item === 'object' ? item.url || item._id || item : item))
    );
  }
  if (typeof val === 'object' && val._id) return String(val._id);
  return String(val);
};

const formatChangeDisplay = (key, val) => {
  if (val === undefined || val === null || val === '') return 'None';
  if (key === 'media' && Array.isArray(val)) return `${val.length} file(s)`;
  if (key === 'platforms' && Array.isArray(val)) return val.length ? val.join(', ') : 'None';
  if ((key === 'goLiveDate' || key === 'scheduledDate') && val) {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? String(val) : d.toISOString().slice(0, 10);
  }
  return String(val);
};

const buildActivityEntry = (action, user = null, details = '', changes = undefined) => ({
  action,
  actorId: user?._id || undefined,
  actorName: user?.name || 'System',
  actorRole: user?.role || '',
  details,
  ...(changes && changes.length > 0 ? { changes } : {}),
  createdAt: new Date(),
});

const applyUserScopeToFilter = async (filter, agencyId, user) => {
  if (!user) return;
  if (user.role === ROLES.MANAGER) {
    const assignedClients = await Client.find({
      agencyId,
      assignedMembers: user._id,
      status: { $ne: 'archived' },
    })
      .select('_id')
      .lean();
    const clientIds = assignedClients.map((c) => c._id);
    filter.$or = [
      { clientId: { $in: clientIds } },
      { assignedTo: user._id },
      { createdBy: user._id },
    ];
  } else if (isWorkerRole(user.role)) {
    filter.$or = [{ assignedTo: user._id }, { createdBy: user._id }];
  }
};

/**
 * Get all posts for an agency.
 */
const getPosts = async (agencyId, queryStr = {}) => {
  const cleanQuery = { ...queryStr };
  const baseFilter = { agencyId };

  if (cleanQuery.onlyDeleted === 'true' || cleanQuery.onlyDeleted === true) {
    baseFilter.isDeleted = true;
    delete cleanQuery.onlyDeleted;
  } else {
    baseFilter.isDeleted = { $ne: true };
    delete cleanQuery.onlyDeleted;
  }

  // Map `platform` query param to `platforms` array field
  if (cleanQuery.platform) {
    baseFilter.platforms = cleanQuery.platform;
    delete cleanQuery.platform;
  }

  // Support comma-separated status list (e.g. pending group from dashboard)
  if (typeof cleanQuery.status === 'string' && cleanQuery.status.includes(',')) {
    const statuses = cleanQuery.status
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (statuses.length > 0) {
      baseFilter.status = { $in: statuses };
    }
    delete cleanQuery.status;
  }

  const dateField = cleanQuery.dateField;
  delete cleanQuery.dateField;

  const andConditions = [];
  if (cleanQuery.$or) {
    andConditions.push({ $or: cleanQuery.$or });
    delete cleanQuery.$or;
  }

  // Filter by exact date (YYYY-MM-DD) or startDate/endDate on scheduledDate
  if (cleanQuery.date) {
    const dayStart = new Date(`${cleanQuery.date}T00:00:00.000Z`);
    const dayEnd = new Date(`${cleanQuery.date}T23:59:59.999Z`);
    if (!Number.isNaN(dayStart.getTime())) {
      if (dateField === 'scheduled') {
        const range = { $gte: dayStart, $lte: dayEnd };
        andConditions.push({
          $or: [
            { scheduledDate: range },
            { scheduledDate: null, deadline: range },
            { scheduledDate: null, deadline: null, createdAt: range },
          ],
        });
      } else {
        baseFilter.scheduledDate = { $gte: dayStart, $lte: dayEnd };
      }
    }
    delete cleanQuery.date;
  } else if (cleanQuery.startDate || cleanQuery.endDate) {
    const range = {};
    if (cleanQuery.startDate) {
      range.$gte = new Date(cleanQuery.startDate);
      delete cleanQuery.startDate;
    }
    if (cleanQuery.endDate) {
      const end = new Date(cleanQuery.endDate);
      end.setUTCHours(23, 59, 59, 999);
      range.$lte = end;
      delete cleanQuery.endDate;
    }
    if (dateField === 'scheduled') {
      andConditions.push({
        $or: [
          { scheduledDate: range },
          { scheduledDate: null, deadline: range },
          { scheduledDate: null, deadline: null, createdAt: range },
        ],
      });
    } else {
      baseFilter.scheduledDate = range;
    }
  }

  if (andConditions.length > 0) {
    baseFilter.$and = andConditions;
  }

  const features = new ApiFeatures(
    Post.find(baseFilter)
      .populate('clientId', 'name companyName logo')
      .populate('createdBy', 'name email')
      .populate('assignedTo', 'name email profession'),
    cleanQuery
  )
    .search()
    .filter()
    .sort()
    .limitFields();

  const countFilter = features.query.getFilter();
  features.paginate();

  const [posts, total] = await Promise.all([
    features.query,
    Post.countDocuments(countFilter),
  ]);

  return { posts, pagination: { ...features.pagination, total } };
};

/**
 * Get a single post by ID, scoped to agency.
 */
const getPost = async (id, agencyId) => {
  const post = await Post.findOne({ _id: id, agencyId, isDeleted: { $ne: true } })
    .populate('clientId', 'name companyName logo')
    .populate('createdBy', 'name email')
    .populate('assignedTo', 'name email profession');

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  return post;
};

/**
 * Resolve default assignee from a client's designer / videoEditor / assignedMembers.
 */
const resolveAutoAssignee = async (data, agencyId) => {
  if (!data.clientId || data.assignedTo) return data.assignedTo;

  const client = await Client.findOne({ _id: data.clientId, agencyId })
    .populate('assignedMembers', 'name')
    .lean();

  if (!client || !Array.isArray(client.assignedMembers) || client.assignedMembers.length === 0) {
    return data.assignedTo;
  }

  const formatStr = `${data.contentFormat || ''} ${data.postType || ''}`;
  const isVideo = /reel|video|short|motion|youtube|anim/i.test(formatStr);
  const roleNamesStr = isVideo ? client.videoEditor : client.designer;

  if (roleNamesStr) {
    const candidates = roleNamesStr
      .split(/[/,&]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    for (const candidate of candidates) {
      const matched = client.assignedMembers.find((m) =>
        (m.name || '').toLowerCase().includes(candidate)
      );
      if (matched) return matched._id;
    }
  }

  return client.assignedMembers[0]._id;
};

const MANAGEMENT_EDITABLE_POST_FIELDS = [
  'title',
  'clientId',
  'assignedTo',
  'description',
  'category',
  'contentPillar',
  'contentPillarSubtype',
  'contentFormat',
  'contentCopy',
  'deptLead',
  'stage',
  'liveUrl',
  'notes',
  'postType',
  'platforms',
  'captions',
  'media',
  'hashtags',
  'scheduledDate',
  'scheduledEndDate',
  'goLiveDate',
  'scheduledTime',
  'publishedAt',
  'status',
  'approvalStatus',
  'priority',
  'deadline',
  'shotList',
  'onScreenText',
  'cta',
  'weekLabel',
  'workStatus',
  'workNotes',
];

const validatePostAgencyRefs = async (data, agencyId) => {
  if (data.clientId) {
    const clientExists = await Client.findOne({ _id: data.clientId, agencyId })
      .select('_id')
      .lean();
    if (!clientExists) {
      throw new ApiError('Selected client not found in your agency', 404);
    }
  }
  if (data.assignedTo) {
    const assigneeExists = await User.findOne({
      _id: data.assignedTo,
      agencyId,
      role: { $in: AGENCY_ROLES },
      status: { $ne: 'inactive' },
    })
      .select('_id')
      .lean();
    if (!assigneeExists) {
      throw new ApiError('Selected assignee not found in your agency', 400);
    }
  }
};

/**
 * Create a new post.
 */
const createPost = async (data, agencyId, user = null) => {
  const payload = { agencyId };
  for (const key of MANAGEMENT_EDITABLE_POST_FIELDS) {
    if (data[key] !== undefined) {
      payload[key] = data[key];
    }
  }
  if (user?._id) {
    payload.createdBy = user._id;
  } else if (data.createdBy) {
    payload.createdBy = data.createdBy;
  }
  await validatePostAgencyRefs(payload, agencyId);

  if (user && isWorkerRole(user.role)) {
    payload.assignedTo = user._id;
  } else if (!payload.assignedTo && payload.clientId) {
    const autoAssigned = await resolveAutoAssignee(payload, agencyId);
    if (autoAssigned) {
      payload.assignedTo = autoAssigned;
    }
  }
  if (payload.stage !== undefined && !(user && isWorkerRole(user.role))) {
    applyStageCompletionSync(payload, payload.stage, {});
  }
  payload.lastActivityAt = new Date();
  payload.activityLog = [
    buildActivityEntry('created', user, `Created plan "${payload.title || ''}"`),
  ];
  const post = await Post.create(payload);

  if (user?._id) {
    await WorkActivity.create({
      agencyId,
      clientId: post.clientId,
      postId: post._id,
      actorId: user._id,
      assigneeId: post.assignedTo,
      action: 'plan_updated',
      previousWorkStatus: '',
      newWorkStatus: post.workStatus || 'pending',
      comment: `Created Content Plan "${post.title}"`,
    });
  }

  emitPlannerActivity(agencyId, {
    type: 'plan',
    action: 'created',
    postId: post._id.toString(),
    postTitle: post.title,
    actorId: user?._id?.toString(),
    actorName: user?.name || 'Team Member',
  });

  return post;
};

/**
 * Update a post.
 */
const WORKER_EDITABLE_POST_FIELDS = [
  'stage',
  'contentCopy',
  'captions',
  'liveUrl',
  'notes',
  'media',
];

const updatePost = async (id, data, agencyId, user = null) => {
  const existingPost = await Post.findOne({ _id: id, agencyId }).lean();
  if (!existingPost) {
    throw new ApiError('Post not found', 404);
  }

  const updateOp = {};
  if (user && isWorkerRole(user.role)) {
    for (const key of WORKER_EDITABLE_POST_FIELDS) {
      if (data[key] !== undefined) {
        updateOp[key] = data[key];
      }
    }
  } else {
    for (const key of MANAGEMENT_EDITABLE_POST_FIELDS) {
      if (data[key] !== undefined) {
        updateOp[key] = data[key];
      }
    }
    await validatePostAgencyRefs(updateOp, agencyId);
  }

  // Stage "Posted" (management only) = task Completed + post Published,
  // so Workspace KPIs/badges and Dashboard counts stay in sync no matter
  // which screen (My Works, Calendar, Content Plan edit) marks it Posted.
  // explicit = fields actually changed vs the stored post, so stale form
  // values resubmitted unchanged don't block the revert when un-Posting.
  if (updateOp.stage !== undefined && !(user && isWorkerRole(user.role))) {
    const merged = { ...existingPost, ...updateOp };
    applyStageCompletionSync(merged, updateOp.stage, {
      prevStage: existingPost.stage || '',
      explicit: {
        workStatus:
          updateOp.workStatus !== undefined &&
          String(updateOp.workStatus) !== String(existingPost.workStatus || 'pending'),
        status:
          updateOp.status !== undefined &&
          String(updateOp.status) !== String(existingPost.status || '') &&
          !isPostedStage(updateOp.stage),
      },
    });
    for (const key of [
      'stage',
      'workStatus',
      'executionStatus',
      'taskApprovalStatus',
      'status',
      'publishingStatus',
      'publishedAt',
    ]) {
      if (merged[key] !== undefined) updateOp[key] = merged[key];
    }
  }

  const changes = [];
  for (const { key, label } of TRACKED_PLAN_FIELDS) {
    if (updateOp[key] !== undefined) {
      const prevNorm = normalizeComparable(existingPost[key]);
      const nextNorm = normalizeComparable(updateOp[key]);
      if (prevNorm !== nextNorm) {
        changes.push({
          field: key,
          label,
          previousValue: formatChangeDisplay(key, existingPost[key]),
          newValue: formatChangeDisplay(key, updateOp[key]),
        });
      }
    }
  }

  const detailsText =
    changes.length > 0
      ? changes.map((c) => `${c.label}: ${c.previousValue} → ${c.newValue}`).join('; ')
      : 'Updated plan details';

  updateOp.lastActivityAt = new Date();

  const post = await Post.findOneAndUpdate(
    { _id: id, agencyId },
    {
      $set: updateOp,
      $push: {
        activityLog: buildActivityEntry('updated', user, detailsText, changes),
      },
    },
    { new: true, runValidators: true }
  );

  if (user?._id && changes.length > 0) {
    const isPublished = updateOp.status === 'published' && existingPost.status !== 'published';
    await WorkActivity.create({
      agencyId,
      clientId: post.clientId,
      postId: post._id,
      actorId: user._id,
      assigneeId: post.assignedTo,
      action: isPublished ? 'published' : 'plan_updated',
      previousWorkStatus: existingPost.workStatus || 'pending',
      newWorkStatus: post.workStatus || 'pending',
      comment: detailsText,
      metadata: { changes },
    });
  }

  emitPlannerActivity(agencyId, {
    type: 'plan',
    action: updateOp.status === 'published' ? 'published' : 'plan_updated',
    postId: post._id.toString(),
    postTitle: post.title,
    actorId: user?._id?.toString(),
    actorName: user?.name || 'Team Member',
  });

  return post;
};

/**
 * Delete a post.
 */
const deletePost = async (id, agencyId, user = null) => {
  const post = await Post.findOneAndUpdate(
    { _id: id, agencyId, isDeleted: { $ne: true } },
    {
      $set: {
        isDeleted: true,
        deletedAt: new Date(),
        deletedBy: user?._id || null,
      },
      $push: {
        activityLog: buildActivityEntry('deleted', user, 'Moved to Trash'),
      },
    },
    { new: true }
  );

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  return post;
};

/**
 * Bulk soft-delete multiple posts (move to Trash).
 */
const bulkDeletePosts = async (ids, agencyId, user = null) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ApiError('Please select at least one post to delete', 400);
  }

  const filter = {
    _id: { $in: ids },
    agencyId,
    isDeleted: { $ne: true },
  };

  await applyUserScopeToFilter(filter, agencyId, user);

  const result = await Post.updateMany(filter, {
    $set: {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user?._id || null,
    },
    $push: {
      activityLog: buildActivityEntry('deleted', user, 'Moved to Trash'),
    },
  });

  const deletedCount = result.modifiedCount || 0;
  if (deletedCount === 0) {
    throw new ApiError('No matching posts found to delete', 404);
  }

  return { deletedCount };
};

/**
 * Restore soft-deleted posts from Trash.
 */
const restorePosts = async (ids, agencyId, user = null) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ApiError('Please select at least one post to restore', 400);
  }

  const filter = {
    _id: { $in: ids },
    agencyId,
    isDeleted: true,
  };

  await applyUserScopeToFilter(filter, agencyId, user);

  const result = await Post.updateMany(filter, {
    $set: { isDeleted: false, deletedAt: null, deletedBy: null },
    $push: {
      activityLog: buildActivityEntry('restored', user, 'Restored from Trash'),
    },
  });

  return { restoredCount: result.modifiedCount || 0 };
};

/**
 * Permanently delete posts from Trash.
 */
const permanentDeletePosts = async (ids, agencyId, user = null) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    throw new ApiError('Please select at least one post to permanently delete', 400);
  }

  const filter = {
    _id: { $in: ids },
    agencyId,
  };

  await applyUserScopeToFilter(filter, agencyId, user);

  const matchingPosts = await Post.find(filter).select('_id').lean();
  const matchingIds = matchingPosts.map((p) => p._id);

  if (matchingIds.length === 0) {
    throw new ApiError('No matching posts found', 404);
  }

  const result = await Post.deleteMany({ _id: { $in: matchingIds }, agencyId });
  await WorkActivity.deleteMany({ agencyId, postId: { $in: matchingIds } });

  return { deletedCount: result.deletedCount || matchingIds.length };
};

/**
 * Bulk reassign tasks (either specific post IDs or all active tasks from one user to another).
 */
const bulkReassignPosts = async ({ ids, fromUserId, toUserId }, agencyId, user = null) => {
  if (!toUserId) {
    throw new ApiError('Please select a target team member to reassign to', 400);
  }

  const targetUser = await User.findOne({
    _id: toUserId,
    agencyId,
    role: { $in: AGENCY_ROLES },
    status: { $ne: 'inactive' },
  }).select('_id name role');

  if (!targetUser) {
    throw new ApiError('Target team member not found or inactive', 404);
  }

  const filter = {
    agencyId,
    isDeleted: { $ne: true },
  };

  if (Array.isArray(ids) && ids.length > 0) {
    filter._id = { $in: ids };
  } else if (fromUserId) {
    filter.assignedTo = fromUserId;
    filter.status = { $nin: ['published', 'cancelled'] };
  } else {
    throw new ApiError('Provide either post ids or fromUserId to reassign', 400);
  }

  await applyUserScopeToFilter(filter, agencyId, user);

  const result = await Post.updateMany(filter, {
    $set: { assignedTo: targetUser._id },
    $push: {
      activityLog: buildActivityEntry('reassigned', user, `Reassigned to ${targetUser.name}`),
    },
  });

  return { reassignedCount: result.modifiedCount || 0 };
};

/**
 * Update the status of a post.
 */
const updatePostStatus = async (id, status, agencyId, user = null) => {
  const existingPost = await Post.findOne({ _id: id, agencyId }).lean();
  if (!existingPost) {
    throw new ApiError('Post not found', 404);
  }

  const changes =
    existingPost.status !== status
      ? [
          {
            field: 'status',
            label: 'Content Status',
            previousValue: existingPost.status || 'planned',
            newValue: status,
          },
        ]
      : [];

  // Publishing a post is the same terminal state as stage "Posted":
  // keep the stage + work completion in sync the other way round.
  const publishedSync =
    status === 'published'
      ? {
          stage: 'Posted',
          workStatus: 'approved',
          executionStatus: 'completed',
          taskApprovalStatus: 'approved',
          publishedAt: existingPost.publishedAt || new Date(),
        }
      : isPostedStage(existingPost.stage) && existingPost.status === 'published'
        ? {
            stage: '',
            workStatus: 'pending',
            executionStatus: 'pending',
            taskApprovalStatus: 'not_submitted',
            publishedAt: null,
          }
        : {};

  const post = await Post.findOneAndUpdate(
    { _id: id, agencyId },
    {
      $set: { status, publishingStatus: status, ...publishedSync, lastActivityAt: new Date() },
      $push: {
        activityLog: buildActivityEntry(
          'status_changed',
          user,
          `Status -> ${status}`,
          changes
        ),
      },
    },
    { new: true, runValidators: true }
  );

  if (user?._id && changes.length > 0) {
    await WorkActivity.create({
      agencyId,
      clientId: post.clientId,
      postId: post._id,
      actorId: user._id,
      assigneeId: post.assignedTo,
      action: status === 'published' ? 'published' : 'plan_updated',
      previousWorkStatus: post.workStatus || 'pending',
      newWorkStatus: post.workStatus || 'pending',
      comment: `Content Status: ${existingPost.status} → ${status}`,
      metadata: { changes },
    });
  }

  emitPlannerActivity(agencyId, {
    type: 'plan',
    action: status === 'published' ? 'published' : 'status_changed',
    postId: post._id.toString(),
    postTitle: post.title,
    actorId: user?._id?.toString(),
    actorName: user?.name || 'Team Member',
  });

  return post;
};

/**
 * Submit a post for approval – sets status and approvalStatus.
 */
const submitForApproval = async (id, agencyId, user = null) => {
  const post = await Post.findOne({ _id: id, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  if (post.status !== 'draft' && post.status !== 'revision_requested') {
    throw new ApiError('Only draft or revision-requested posts can be submitted for approval', 400);
  }

  post.status = 'pending_approval';
  post.approvalStatus = 'pending';
  post.activityLog = [
    ...(post.activityLog || []),
    buildActivityEntry('submitted_for_approval', user, 'Submitted for client approval'),
  ];
  await post.save();

  return post;
};

module.exports = {
  getPosts,
  getPost,
  createPost,
  updatePost,
  deletePost,
  bulkDeletePosts,
  restorePosts,
  permanentDeletePosts,
  bulkReassignPosts,
  updatePostStatus,
  submitForApproval,
};

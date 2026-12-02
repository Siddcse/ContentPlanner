const { Post, Client, WorkActivity } = require('../models');
const ApiError = require('../utils/ApiError');
const ApiFeatures = require('../utils/apiFeatures');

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

  // Filter by exact date (YYYY-MM-DD) or startDate/endDate on scheduledDate
  if (cleanQuery.date) {
    const dayStart = new Date(`${cleanQuery.date}T00:00:00.000Z`);
    const dayEnd = new Date(`${cleanQuery.date}T23:59:59.999Z`);
    if (!Number.isNaN(dayStart.getTime())) {
      baseFilter.scheduledDate = { $gte: dayStart, $lte: dayEnd };
    }
    delete cleanQuery.date;
  } else if (cleanQuery.startDate || cleanQuery.endDate) {
    baseFilter.scheduledDate = {};
    if (cleanQuery.startDate) {
      baseFilter.scheduledDate.$gte = new Date(cleanQuery.startDate);
      delete cleanQuery.startDate;
    }
    if (cleanQuery.endDate) {
      const end = new Date(cleanQuery.endDate);
      end.setUTCHours(23, 59, 59, 999);
      baseFilter.scheduledDate.$lte = end;
      delete cleanQuery.endDate;
    }
  }

  const features = new ApiFeatures(
    Post.find(baseFilter)
      .populate('clientId', 'name companyName')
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
    .populate('clientId', 'name companyName')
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

/**
 * Create a new post.
 */
const createPost = async (data, agencyId) => {
  const payload = { ...data, agencyId };
  if (!payload.assignedTo && payload.clientId) {
    const autoAssigned = await resolveAutoAssignee(payload, agencyId);
    if (autoAssigned) {
      payload.assignedTo = autoAssigned;
    }
  }
  const post = await Post.create(payload);
  return post;
};

/**
 * Update a post.
 */
const updatePost = async (id, data, agencyId) => {
  const post = await Post.findOneAndUpdate(
    { _id: id, agencyId },
    data,
    { new: true, runValidators: true }
  );

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  return post;
};

/**
 * Delete a post.
 */
const deletePost = async (id, agencyId, user = null) => {
  const post = await Post.findOneAndUpdate(
    { _id: id, agencyId, isDeleted: { $ne: true } },
    {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user?._id || null,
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

  if (user?.role === 'team_member') {
    filter.$or = [{ assignedTo: user._id }, { createdBy: user._id }];
  }

  const result = await Post.updateMany(filter, {
    isDeleted: true,
    deletedAt: new Date(),
    deletedBy: user?._id || null,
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

  if (user?.role === 'team_member') {
    filter.$or = [{ assignedTo: user._id }, { createdBy: user._id }];
  }

  const result = await Post.updateMany(filter, {
    $set: { isDeleted: false, deletedAt: null, deletedBy: null },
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

  if (user?.role === 'team_member') {
    filter.$or = [{ assignedTo: user._id }, { createdBy: user._id }];
  }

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
 * Update the status of a post.
 */
const updatePostStatus = async (id, status, agencyId) => {
  const post = await Post.findOneAndUpdate(
    { _id: id, agencyId },
    { status },
    { new: true, runValidators: true }
  );

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  return post;
};

/**
 * Submit a post for approval – sets status and approvalStatus.
 */
const submitForApproval = async (id, agencyId) => {
  const post = await Post.findOne({ _id: id, agencyId });

  if (!post) {
    throw new ApiError('Post not found', 404);
  }

  if (post.status !== 'draft' && post.status !== 'revision_requested') {
    throw new ApiError('Only draft or revision-requested posts can be submitted for approval', 400);
  }

  post.status = 'pending_approval';
  post.approvalStatus = 'pending';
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
  updatePostStatus,
  submitForApproval,
};

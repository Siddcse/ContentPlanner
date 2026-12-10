const postService = require('../services/postService');
const { Client } = require('../models');
const catchAsync = require('../utils/catchAsync');
const ApiError = require('../utils/ApiError');
const { ROLES, isAdminRole, isWorkerRole } = require('../constants/roles');

/**
 * Helper to check if a user has access to a specific post's client.
 */
const ensurePostAccess = async (post, user) => {
  if (isAdminRole(user.role)) return;

  if (user.role === ROLES.CLIENT) {
    if (!user.clientId || (post.clientId._id?.toString() !== user.clientId.toString() && post.clientId.toString() !== user.clientId.toString())) {
      throw new ApiError('Not authorized to access this post', 403);
    }
    return;
  }

  const isAssigned = post.assignedTo?._id?.toString() === user._id.toString() || post.assignedTo?.toString() === user._id.toString();
  const isCreator = post.createdBy?._id?.toString() === user._id.toString() || post.createdBy?.toString() === user._id.toString();
  if (isAssigned || isCreator) return;

  const clientId = post.clientId?._id || post.clientId;
  if (clientId) {
    const client = await Client.findOne({
      _id: clientId,
      agencyId: user.agencyId,
      assignedMembers: user._id,
    });
    if (client) return;
  }
  throw new ApiError('Not authorized to access this post', 403);
};

const getPosts = catchAsync(async (req, res) => {
  const query = { ...req.query };
  delete query.$or;

  if (req.user.role === ROLES.CLIENT) {
    if (!req.user.clientId) {
      return res.status(200).json({ success: true, data: [], pagination: { page: 1, limit: 10, total: 0 } });
    }
    query.clientId = req.user.clientId.toString();
  } else if (req.user.role === ROLES.MANAGER) {
    const assignedClients = await Client.find({
      agencyId: req.user.agencyId,
      assignedMembers: req.user._id,
      status: { $ne: 'archived' },
    })
      .select('_id')
      .lean();
    const clientIds = assignedClients.map((c) => c._id);
    query.$or = [
      { clientId: { $in: clientIds } },
      { assignedTo: req.user._id },
      { createdBy: req.user._id },
    ];
  } else if (isWorkerRole(req.user.role)) {
    query.$or = [
      { assignedTo: req.user._id },
      { createdBy: req.user._id },
    ];
  }

  const { posts, pagination } = await postService.getPosts(
    req.user.agencyId,
    query
  );

  res.status(200).json({
    success: true,
    data: posts,
    pagination,
  });
});

const getPost = catchAsync(async (req, res) => {
  const post = await postService.getPost(req.params.id, req.user.agencyId);
  await ensurePostAccess(post, req.user);

  res.status(200).json({
    success: true,
    data: post,
  });
});

const createPost = catchAsync(async (req, res) => {
  const data = {
    ...req.body,
    createdBy: req.user._id,
  };

  if (!isAdminRole(req.user.role)) {
    const client = await Client.findOne({
      _id: req.body.clientId,
      agencyId: req.user.agencyId,
      assignedMembers: req.user._id,
    });
    if (!client) {
      throw new ApiError('Not authorized to create posts for this client', 403);
    }

    if (isWorkerRole(req.user.role)) {
      if (
        req.body.assignedTo &&
        String(req.body.assignedTo) !== req.user._id.toString()
      ) {
        throw new ApiError(
          'Editors/Designers can only assign tasks to themselves.',
          403
        );
      }
      data.assignedTo = req.user._id;
    } else if (req.user.role === ROLES.MANAGER && req.body.assignedTo) {
      const isClientMember = (client.assignedMembers || []).some(
        (id) => id.toString() === String(req.body.assignedTo)
      );
      if (!isClientMember) {
        throw new ApiError(
          'Managers can only assign tasks to team members assigned to this client.',
          403
        );
      }
    }
  }

  const post = await postService.createPost(data, req.user.agencyId, req.user);

  res.status(201).json({
    success: true,
    data: post,
  });
});

const updatePost = catchAsync(async (req, res) => {
  const existing = await postService.getPost(req.params.id, req.user.agencyId);
  await ensurePostAccess(existing, req.user);

  if (isWorkerRole(req.user.role) && req.body.assignedTo !== undefined) {
    const requestedAssignee = req.body.assignedTo
      ? String(req.body.assignedTo)
      : '';
    const existingAssignee = existing.assignedTo?._id
      ? existing.assignedTo._id.toString()
      : existing.assignedTo
      ? String(existing.assignedTo)
      : '';

    if (
      requestedAssignee &&
      requestedAssignee !== req.user._id.toString() &&
      requestedAssignee !== existingAssignee
    ) {
      throw new ApiError(
        'Only Admin or Manager can assign tasks to other employees.',
        403
      );
    }
  } else if (req.user.role === ROLES.MANAGER && req.body.assignedTo) {
    const clientId = existing.clientId?._id || existing.clientId;
    const client = await Client.findOne({
      _id: clientId,
      agencyId: req.user.agencyId,
      assignedMembers: req.user._id,
    }).select('assignedMembers');
    if (!client) {
      throw new ApiError('Managers can only manage posts for their assigned clients.', 403);
    }
    const isClientMember = (client.assignedMembers || []).some(
      (id) => id.toString() === String(req.body.assignedTo)
    );
    if (!isClientMember) {
      throw new ApiError(
        'Managers can only assign tasks to team members assigned to this client.',
        403
      );
    }
  }

  const post = await postService.updatePost(
    req.params.id,
    req.body,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

const deletePost = catchAsync(async (req, res) => {
  const existing = await postService.getPost(req.params.id, req.user.agencyId);
  await ensurePostAccess(existing, req.user);

  await postService.deletePost(req.params.id, req.user.agencyId, req.user);

  res.status(200).json({
    success: true,
    message: 'Post moved to Trash',
  });
});

const bulkDeletePosts = catchAsync(async (req, res) => {
  const { ids } = req.body;
  const result = await postService.bulkDeletePosts(
    ids,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: result,
    message: `${result.deletedCount} post(s) moved to Trash`,
  });
});

const restorePosts = catchAsync(async (req, res) => {
  const { ids } = req.body;
  const result = await postService.restorePosts(
    ids,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: result,
    message: `${result.restoredCount} post(s) restored`,
  });
});

const permanentDeletePosts = catchAsync(async (req, res) => {
  const { ids } = req.body;
  const result = await postService.permanentDeletePosts(
    ids,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: result,
    message: `${result.deletedCount} post(s) permanently deleted`,
  });
});

const bulkReassignPosts = catchAsync(async (req, res) => {
  const { ids, fromUserId, toUserId } = req.body;
  const result = await postService.bulkReassignPosts(
    { ids, fromUserId, toUserId },
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: result,
    message: `${result.reassignedCount} task(s) reassigned`,
  });
});

const updatePostStatus = catchAsync(async (req, res) => {
  const existing = await postService.getPost(req.params.id, req.user.agencyId);
  await ensurePostAccess(existing, req.user);

  const post = await postService.updatePostStatus(
    req.params.id,
    req.body.status,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

const submitForApproval = catchAsync(async (req, res) => {
  const existing = await postService.getPost(req.params.id, req.user.agencyId);
  await ensurePostAccess(existing, req.user);

  const post = await postService.submitForApproval(
    req.params.id,
    req.user.agencyId,
    req.user
  );

  res.status(200).json({
    success: true,
    data: post,
  });
});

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

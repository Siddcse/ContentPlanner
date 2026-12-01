const {
  Post,
  Client,
  User,
  ContentImportBatch,
  WorkActivity,
} = require('../models');
const ApiError = require('../utils/ApiError');
const notificationService = require('./notificationService');

const isPostOverdue = (post) => {
  const due = post.deadline || post.scheduledDate;
  if (!due) return false;
  if (['approved'].includes(post.workStatus) || post.status === 'published') return false;
  return new Date(due).getTime() < Date.now();
};

/**
 * Employee Workspace: returns assigned companies, assigned content plans, and assigned tasks.
 */
const getMyWorkspaceTasks = async (user, query = {}) => {
  const agencyId = user.agencyId;
  const userId = user._id;

  const clientFilter = {
    agencyId,
    status: { $ne: 'archived' },
  };
  if (user.role === 'team_member') {
    clientFilter.assignedMembers = userId;
  }

  const assignedClients = await Client.find(clientFilter)
    .select('name companyName industry socialPlatforms status')
    .sort('name')
    .lean();

  const postFilter = {
    agencyId,
    isDeleted: { $ne: true },
    assignedTo: userId,
  };

  if (query.clientId) postFilter.clientId = query.clientId;
  if (query.workStatus && query.workStatus !== 'all') postFilter.workStatus = query.workStatus;
  if (query.priority && query.priority !== 'all') postFilter.priority = query.priority;
  if (query.batchId) postFilter.importBatchId = query.batchId;
  if (query.search) {
    postFilter.$or = [
      { title: { $regex: query.search, $options: 'i' } },
      { description: { $regex: query.search, $options: 'i' } },
      { contentCopy: { $regex: query.search, $options: 'i' } },
    ];
  }

  const tasks = await Post.find(postFilter)
    .populate('clientId', 'name companyName')
    .populate('importBatchId', 'campaignName dateRange brandName')
    .populate('reviewedBy', 'name email')
    .sort({ deadline: 1, scheduledDate: 1, createdAt: -1 })
    .lean();

  const batchIds = Array.from(
    new Set(
      tasks
        .map((t) => (t.importBatchId ? String(t.importBatchId._id || t.importBatchId) : null))
        .filter(Boolean)
    )
  );

  const assignedPlans = batchIds.length
    ? await ContentImportBatch.find({ _id: { $in: batchIds }, agencyId })
        .populate('clientId', 'name companyName')
        .sort('-createdAt')
        .lean()
    : [];

  const enrichedTasks = tasks.map((t) => ({
    ...t,
    isOverdue: isPostOverdue(t),
  }));

  const stats = {
    total: enrichedTasks.length,
    pending: enrichedTasks.filter((t) => t.workStatus === 'pending').length,
    inProgress: enrichedTasks.filter((t) => t.workStatus === 'in_progress').length,
    submitted: enrichedTasks.filter((t) => t.workStatus === 'submitted').length,
    approved: enrichedTasks.filter((t) => t.workStatus === 'approved').length,
    changesRequested: enrichedTasks.filter((t) => t.workStatus === 'changes_requested').length,
    rejected: enrichedTasks.filter((t) => t.workStatus === 'rejected').length,
    overdue: enrichedTasks.filter((t) => t.isOverdue).length,
  };

  return {
    assignedClients,
    assignedPlans,
    tasks: enrichedTasks,
    stats,
  };
};

/**
 * Employee updates task workStatus, workNotes, or attaches media.
 */
const updateTaskWork = async (postId, data, user) => {
  const agencyId = user.agencyId;
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Task/post not found', 404);
  }

  if (
    user.role === 'team_member' &&
    (!post.assignedTo || post.assignedTo.toString() !== user._id.toString())
  ) {
    throw new ApiError('You can only update tasks assigned to you', 403);
  }

  const prevWorkStatus = post.workStatus || 'pending';
  let action = 'status_updated';

  if (data.workStatus !== undefined) {
    const allowedEmployeeStatuses = ['pending', 'in_progress', 'submitted'];
    if (user.role === 'team_member' && !allowedEmployeeStatuses.includes(data.workStatus)) {
      throw new ApiError('Employees can only set status to pending, in_progress, or submitted', 403);
    }
    post.workStatus = data.workStatus;
    if (data.workStatus === 'in_progress' && post.status === 'planned') {
      post.status = 'draft';
    }
    if (data.workStatus === 'submitted') {
      post.submittedAt = new Date();
      action = prevWorkStatus === 'changes_requested' ? 'resubmitted' : 'submitted';
    }
  }

  if (data.workNotes !== undefined) {
    post.workNotes = String(data.workNotes);
    if (!data.workStatus) action = 'note_added';
  }

  if (Array.isArray(data.media)) {
    post.media = data.media;
    if (!data.workStatus) action = 'media_uploaded';
  }

  if (data.contentCopy !== undefined) {
    post.contentCopy = data.contentCopy;
    if (post.platforms && post.platforms.length > 0) {
      const nextCaptions = { ...(post.captions || {}) };
      for (const pl of post.platforms) {
        nextCaptions[pl] = data.contentCopy;
      }
      post.captions = nextCaptions;
      post.markModified('captions');
    }
  }

  await post.save();

  await WorkActivity.create({
    agencyId,
    clientId: post.clientId,
    postId: post._id,
    actorId: user._id,
    assigneeId: post.assignedTo,
    action,
    previousWorkStatus: prevWorkStatus,
    newWorkStatus: post.workStatus,
    comment: data.comment || data.workNotes || '',
  });

  if (post.workStatus === 'submitted') {
    const admins = await User.find({
      agencyId,
      role: 'agency_admin',
      status: 'active',
    }).select('_id');

    for (const admin of admins) {
      await notificationService.createNotification({
        agencyId,
        recipientId: admin._id,
        senderId: user._id,
        title: 'Work Submitted for Review',
        message: `${user.name} submitted "${post.title}" for Admin review.`,
        type: 'work_submitted',
        relatedPostId: post._id,
        relatedClientId: post.clientId,
      });
    }
  }

  return post;
};

/**
 * Employee explicitly submits or resubmits work for Admin review.
 */
const submitTaskWork = async (postId, data, user) => {
  return updateTaskWork(
    postId,
    {
      ...data,
      workStatus: 'submitted',
    },
    user
  );
};

/**
 * Admin Work Monitoring overview: employee-wise, company-wise, and filterable tasks.
 */
const getAdminMonitoring = async (agencyId, query = {}) => {
  const [employees, clients, allPosts] = await Promise.all([
    User.find({
      agencyId,
      role: { $in: ['team_member', 'agency_admin'] },
      status: { $ne: 'inactive' },
    })
      .select('name email role profession avatar')
      .sort('name')
      .lean(),
    Client.find({ agencyId, status: { $ne: 'archived' } })
      .select('name companyName assignedMembers')
      .sort('name')
      .lean(),
    Post.find({ agencyId, isDeleted: { $ne: true } })
      .populate('clientId', 'name companyName')
      .populate('assignedTo', 'name email profession')
      .populate('importBatchId', 'campaignName dateRange')
      .populate('reviewedBy', 'name email')
      .sort({ deadline: 1, scheduledDate: 1, updatedAt: -1 })
      .lean(),
  ]);

  const enrichedAll = allPosts.map((p) => ({
    ...p,
    workStatus: p.workStatus || 'pending',
    isOverdue: isPostOverdue(p),
  }));

  const summary = {
    total: enrichedAll.length,
    pending: enrichedAll.filter((p) => p.workStatus === 'pending').length,
    inProgress: enrichedAll.filter((p) => p.workStatus === 'in_progress').length,
    submitted: enrichedAll.filter((p) => p.workStatus === 'submitted').length,
    approved: enrichedAll.filter((p) => p.workStatus === 'approved').length,
    changesRequested: enrichedAll.filter((p) => p.workStatus === 'changes_requested').length,
    rejected: enrichedAll.filter((p) => p.workStatus === 'rejected').length,
    overdue: enrichedAll.filter((p) => p.isOverdue).length,
  };

  const employeeStats = employees.map((emp) => {
    const empId = emp._id.toString();
    const empTasks = enrichedAll.filter(
      (p) => p.assignedTo && String(p.assignedTo._id || p.assignedTo) === empId
    );
    return {
      employee: emp,
      total: empTasks.length,
      pending: empTasks.filter((t) => t.workStatus === 'pending').length,
      inProgress: empTasks.filter((t) => t.workStatus === 'in_progress').length,
      submitted: empTasks.filter((t) => t.workStatus === 'submitted').length,
      approved: empTasks.filter((t) => t.workStatus === 'approved').length,
      changesRequested: empTasks.filter((t) => t.workStatus === 'changes_requested').length,
      rejected: empTasks.filter((t) => t.workStatus === 'rejected').length,
      overdue: empTasks.filter((t) => t.isOverdue).length,
    };
  });

  const companyStats = clients.map((cl) => {
    const clId = cl._id.toString();
    const clTasks = enrichedAll.filter(
      (p) => p.clientId && String(p.clientId._id || p.clientId) === clId
    );
    const approvedCount = clTasks.filter((t) => t.workStatus === 'approved').length;
    return {
      client: { _id: cl._id, name: cl.name, companyName: cl.companyName },
      total: clTasks.length,
      pending: clTasks.filter((t) => t.workStatus === 'pending').length,
      inProgress: clTasks.filter((t) => t.workStatus === 'in_progress').length,
      submitted: clTasks.filter((t) => t.workStatus === 'submitted').length,
      approved: approvedCount,
      overdue: clTasks.filter((t) => t.isOverdue).length,
      progressPct: clTasks.length > 0 ? Math.round((approvedCount / clTasks.length) * 100) : 0,
    };
  });

  let filteredTasks = enrichedAll;
  if (query.assignedTo && query.assignedTo !== 'all') {
    filteredTasks = filteredTasks.filter(
      (p) => p.assignedTo && String(p.assignedTo._id || p.assignedTo) === query.assignedTo
    );
  }
  if (query.clientId && query.clientId !== 'all') {
    filteredTasks = filteredTasks.filter(
      (p) => p.clientId && String(p.clientId._id || p.clientId) === query.clientId
    );
  }
  if (query.workStatus && query.workStatus !== 'all') {
    if (query.workStatus === 'overdue') {
      filteredTasks = filteredTasks.filter((p) => p.isOverdue);
    } else {
      filteredTasks = filteredTasks.filter((p) => p.workStatus === query.workStatus);
    }
  }
  if (query.search) {
    const q = String(query.search).toLowerCase();
    filteredTasks = filteredTasks.filter(
      (p) =>
        (p.title || '').toLowerCase().includes(q) ||
        (p.clientId?.companyName || p.clientId?.name || '').toLowerCase().includes(q) ||
        (p.assignedTo?.name || '').toLowerCase().includes(q)
    );
  }

  return {
    summary,
    employeeStats,
    companyStats,
    tasks: filteredTasks,
  };
};

/**
 * Admin reviews an employee's submitted work (approve, reject, request_changes).
 */
const reviewTaskWork = async (postId, { action, feedback = '' }, adminUser) => {
  const agencyId = adminUser.agencyId;
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Task/post not found', 404);
  }

  const prevWorkStatus = post.workStatus || 'pending';
  let nextWorkStatus;
  let activityAction;
  let notifType;
  let notifTitle;

  if (action === 'approve') {
    nextWorkStatus = 'approved';
    activityAction = 'approved';
    notifType = 'work_approved';
    notifTitle = 'Work Approved';
    // Move post to draft/ready for client approval or scheduling, never auto-publish
    if (post.status === 'planned') {
      post.status = 'draft';
    }
  } else if (action === 'request_changes') {
    if (!feedback.trim()) {
      throw new ApiError('Feedback comment is required when requesting changes', 400);
    }
    nextWorkStatus = 'changes_requested';
    activityAction = 'changes_requested';
    notifType = 'work_changes_requested';
    notifTitle = 'Changes Requested on Task';
  } else if (action === 'reject') {
    nextWorkStatus = 'rejected';
    activityAction = 'rejected';
    notifType = 'work_rejected';
    notifTitle = 'Work Rejected';
  } else {
    throw new ApiError('Invalid review action. Use approve, request_changes, or reject', 400);
  }

  post.workStatus = nextWorkStatus;
  post.reviewedAt = new Date();
  post.reviewedBy = adminUser._id;
  post.reviewFeedback = feedback.trim();
  await post.save();

  await WorkActivity.create({
    agencyId,
    clientId: post.clientId,
    postId: post._id,
    actorId: adminUser._id,
    assigneeId: post.assignedTo,
    action: activityAction,
    previousWorkStatus: prevWorkStatus,
    newWorkStatus: nextWorkStatus,
    comment: feedback.trim(),
  });

  if (post.assignedTo) {
    await notificationService.createNotification({
      agencyId,
      recipientId: post.assignedTo,
      senderId: adminUser._id,
      title: notifTitle,
      message: feedback.trim()
        ? `${adminUser.name} reviewed "${post.title}": ${feedback.trim()}`
        : `${adminUser.name} marked "${post.title}" as ${nextWorkStatus.replace('_', ' ')}.`,
      type: notifType,
      relatedPostId: post._id,
      relatedClientId: post.clientId,
    });
  }

  return post;
};

/**
 * Admin reassigns a task to another employee in the agency.
 */
const reassignTask = async (postId, assigneeId, adminUser) => {
  const agencyId = adminUser.agencyId;
  const [post, assignee] = await Promise.all([
    Post.findOne({ _id: postId, agencyId }),
    User.findOne({
      _id: assigneeId,
      agencyId,
      role: { $in: ['team_member', 'agency_admin'] },
      status: { $ne: 'inactive' },
    }),
  ]);

  if (!post) throw new ApiError('Task/post not found', 404);
  if (!assignee) throw new ApiError('Target employee not found in your agency', 404);

  post.assignedTo = assignee._id;
  await post.save();

  await WorkActivity.create({
    agencyId,
    clientId: post.clientId,
    postId: post._id,
    actorId: adminUser._id,
    assigneeId: assignee._id,
    action: 'reassigned',
    previousWorkStatus: post.workStatus,
    newWorkStatus: post.workStatus,
    comment: `Assigned to ${assignee.name}`,
  });

  await notificationService.createNotification({
    agencyId,
    recipientId: assignee._id,
    senderId: adminUser._id,
    title: 'Task Assigned to You',
    message: `"${post.title}" has been assigned to you by ${adminUser.name}.`,
    type: 'post_assigned',
    relatedPostId: post._id,
    relatedClientId: post.clientId,
  });

  return post;
};

/**
 * Get activity history for a post.
 */
const getTaskHistory = async (postId, user) => {
  const post = await Post.findOne({ _id: postId, agencyId: user.agencyId }).lean();
  if (!post) throw new ApiError('Task/post not found', 404);

  if (
    user.role === 'team_member' &&
    (!post.assignedTo || post.assignedTo.toString() !== user._id.toString())
  ) {
    throw new ApiError('Unauthorized to view this task history', 403);
  }

  return WorkActivity.find({ agencyId: user.agencyId, postId })
    .populate('actorId', 'name email role')
    .populate('assigneeId', 'name email')
    .sort('-createdAt')
    .lean();
};

/**
 * Get activity history for an employee (Admin only).
 */
const getEmployeeHistory = async (employeeId, agencyId) => {
  return WorkActivity.find({
    agencyId,
    $or: [{ actorId: employeeId }, { assigneeId: employeeId }],
  })
    .populate('actorId', 'name email role')
    .populate('assigneeId', 'name email')
    .populate('postId', 'title workStatus scheduledDate')
    .populate('clientId', 'name companyName')
    .sort('-createdAt')
    .limit(100)
    .lean();
};

module.exports = {
  getMyWorkspaceTasks,
  updateTaskWork,
  submitTaskWork,
  getAdminMonitoring,
  reviewTaskWork,
  reassignTask,
  getTaskHistory,
  getEmployeeHistory,
};

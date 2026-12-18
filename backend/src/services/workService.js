const {
  Agency,
  Post,
  Client,
  User,
  ContentImportBatch,
  WorkActivity,
  TaskApprovalLog,
} = require('../models');
const ApiError = require('../utils/ApiError');
const notificationService = require('./notificationService');
const { emitToAgency, getOnlineUserIds } = require('../sockets/socket');
const {
  ROLES,
  ADMIN_ROLES,
  AGENCY_ROLES,
  isAdminRole,
  isManagementRole,
  isWorkerRole,
} = require('../constants/roles');
const {
  isPostedStage,
  getEffectiveWorkStatus,
  applyStageCompletionSync,
} = require('../utils/postStage');

const deriveTaskStatuses = (post) => {
  const ws = post.workStatus || 'pending';
  // A Posted stage means the task is live: always surface it as
  // completed + approved, even for rows saved before the sync existed.
  const posted = isPostedStage(post.stage);
  const executionStatus = posted
    ? 'completed'
    : post.executionStatus ||
      (ws === 'approved' || ws === 'submitted'
        ? 'completed'
        : ws === 'in_progress'
          ? 'in_progress'
          : 'pending');
  const taskApprovalStatus = posted
    ? 'approved'
    : post.taskApprovalStatus ||
      (ws === 'approved'
        ? 'approved'
        : ws === 'submitted'
          ? 'submitted'
          : ws === 'changes_requested'
            ? 'revision_required'
            : ws === 'rejected'
              ? 'rejected'
              : 'not_submitted');
  const publishingStatus = posted
    ? 'published'
    : post.publishingStatus || post.status || 'planned';
  const submissionVersion = post.submissionVersion || (post.submittedAt ? 1 : 0);

  return {
    executionStatus,
    taskApprovalStatus,
    publishingStatus,
    submissionVersion,
  };
};

const isTaskApprovalEnabled = async (agencyId) => {
  const agency = await Agency.findById(agencyId).select('taskApprovalEnabled').lean();
  return Boolean(agency?.taskApprovalEnabled);
};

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

/**
 * Format elapsed seconds into a human-readable duration (e.g. "19m 17s", "45s").
 */
const formatElapsedDuration = (totalSeconds) => {
  const safe = Math.max(0, Math.floor(totalSeconds || 0));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
  }
  if (mins > 0) {
    return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  }
  return `${secs}s`;
};

/**
 * Close an active timer segment on a post and accumulate elapsed seconds.
 */
const closeActiveTimerSegment = (post, now, nextSessionStatus = 'paused') => {
  let elapsed = 0;
  if (post.activeSessionStart) {
    elapsed = Math.max(
      0,
      Math.floor((now.getTime() - new Date(post.activeSessionStart).getTime()) / 1000)
    );
    post.totalWorkSeconds = (post.totalWorkSeconds || 0) + elapsed;

    const sessions = post.workSessions || [];
    for (let i = sessions.length - 1; i >= 0; i -= 1) {
      if (sessions[i].status === 'active') {
        sessions[i].endedAt = now;
        sessions[i].durationSeconds = (sessions[i].durationSeconds || 0) + elapsed;
        sessions[i].status = nextSessionStatus;
        break;
      }
    }
    post.activeSessionStart = null;
    post.activeTimerUserId = null;
  } else if (nextSessionStatus === 'stopped') {
    const sessions = post.workSessions || [];
    for (let i = sessions.length - 1; i >= 0; i -= 1) {
      if (sessions[i].status === 'paused') {
        sessions[i].status = 'stopped';
        if (!sessions[i].endedAt) sessions[i].endedAt = now;
        break;
      }
    }
  }
  return elapsed;
};

/**
 * Employee controls their own work timer (start, pause, resume, stop).
 */
const controlWorkTimer = async (postId, action, user) => {
  const validActions = ['start', 'pause', 'resume', 'stop'];
  if (!validActions.includes(action)) {
    throw new ApiError('Invalid timer action. Use start, pause, resume, or stop', 400);
  }

  const agencyId = user.agencyId;
  const post = await Post.findOne({ _id: postId, agencyId, isDeleted: { $ne: true } });
  if (!post) {
    throw new ApiError('Task/post not found', 404);
  }

  const isAssignedEmployee =
    Boolean(post.assignedTo) && post.assignedTo.toString() === user._id.toString();
  const isManagerOrAdmin = isManagementRole(user.role);

  if (!isAssignedEmployee && !isManagerOrAdmin) {
    throw new ApiError('Only the assigned employee or management can control this task timer', 403);
  }

  if (user.role === ROLES.MANAGER && !isAssignedEmployee && post.clientId) {
    const assignedClient = await Client.findOne({
      _id: post.clientId,
      agencyId,
      assignedMembers: user._id,
    })
      .select('_id')
      .lean();
    if (!assignedClient) {
      throw new ApiError('Managers can only control timers for their assigned clients', 403);
    }
  }

  const targetEmployeeId =
    user.role === ROLES.MANAGER || !post.assignedTo ? user._id : post.assignedTo;
  const now = new Date();
  const prevWorkStatus = post.workStatus || 'pending';
  let activityAction = '';
  let comment = '';

  if (action === 'start' || action === 'resume') {
    if (post.activeSessionStart) {
      throw new ApiError('Timer is already running for this task', 400);
    }

    const otherActive = await Post.findOne({
      agencyId,
      _id: { $ne: post._id },
      activeTimerUserId: targetEmployeeId,
      activeSessionStart: { $ne: null },
      isDeleted: { $ne: true },
    })
      .select('title')
      .lean();

    if (otherActive) {
      throw new ApiError(
        `An active timer is already running on "${otherActive.title}". Pause or stop it first.`,
        400
      );
    }

    const hasPreviousSessions = Array.isArray(post.workSessions) && post.workSessions.length > 0;
    if (action === 'resume' && !hasPreviousSessions) {
      throw new ApiError('No previous work session to resume. Start work first.', 400);
    }

    post.activeSessionStart = now;
    post.activeTimerUserId = targetEmployeeId;
    post.lastActivityAt = now;
    if (['pending', 'changes_requested', 'rejected'].includes(prevWorkStatus)) {
      post.workStatus = 'in_progress';
      if (post.status === 'planned') post.status = 'draft';
    }

    post.workSessions.push({
      employeeId: targetEmployeeId,
      startedAt: now,
      endedAt: null,
      durationSeconds: 0,
      status: 'active',
    });

    activityAction = action === 'resume' ? 'work_resumed' : 'work_started';
    comment = action === 'resume' ? 'Resumed work session' : 'Started work session';
  } else if (action === 'pause') {
    if (!post.activeSessionStart) {
      throw new ApiError('Timer is not currently running', 400);
    }
    const elapsed = closeActiveTimerSegment(post, now, 'paused');
    post.lastActivityAt = now;
    activityAction = 'work_paused';
    comment = `Paused work session (+${formatElapsedDuration(elapsed)})`;
  } else if (action === 'stop') {
    const lastSession = (post.workSessions || [])[post.workSessions.length - 1];
    if (!post.activeSessionStart && (!lastSession || lastSession.status === 'stopped')) {
      throw new ApiError('No active or paused work session to stop', 400);
    }
    const elapsed = closeActiveTimerSegment(post, now, 'stopped');
    post.lastActivityAt = now;
    activityAction = 'work_stopped';
    comment =
      elapsed > 0
        ? `Stopped work session (+${formatElapsedDuration(elapsed)})`
        : 'Stopped work session';
  }

  await post.save();

  await WorkActivity.create({
    agencyId,
    clientId: post.clientId,
    postId: post._id,
    actorId: user._id,
    assigneeId: post.assignedTo,
    action: activityAction,
    previousWorkStatus: prevWorkStatus,
    newWorkStatus: post.workStatus,
    comment,
    metadata: {
      totalWorkSeconds: post.totalWorkSeconds || 0,
      activeSessionStart: post.activeSessionStart,
    },
  });

  emitPlannerActivity(agencyId, {
    type: 'timer',
    action: activityAction,
    postId: post._id.toString(),
    postTitle: post.title,
    actorId: user._id.toString(),
    actorName: user.name,
    workStatus: post.workStatus,
    totalWorkSeconds: post.totalWorkSeconds || 0,
    activeSessionStart: post.activeSessionStart,
  });

  return post;
};

const isPostOverdue = (post) => {
  const due = post.deadline || post.scheduledDate;
  if (!due) return false;
  if (isPostedStage(post.stage)) return false;
  if (['approved'].includes(post.workStatus) || post.status === 'published') return false;
  const dueDate = new Date(due);
  if (Number.isNaN(dueDate.getTime())) return false;
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const dueDay = new Date(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate());
  return dueDay.getTime() < startOfToday.getTime();
};

const getTaskProgressPct = (workStatus, stage) => {
  if (isPostedStage(stage)) return 100;
  switch (workStatus) {
    case 'approved':
      return 100;
    case 'submitted':
      return 85;
    case 'changes_requested':
      return 60;
    case 'in_progress':
      return 40;
    case 'rejected':
      return 25;
    default:
      return 0;
  }
};

/**
 * Manager Workspace: returns assigned companies with health/progress,
 * imported content plans with task counts, authorized employees with live
 * monitoring state, and filterable tasks.
 */
const parseDateBoundary = (dateStr, endOfDay = false) => {
  if (!dateStr) return null;
  const parts = String(dateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  return endOfDay
    ? new Date(y, m - 1, d, 23, 59, 59, 999).getTime()
    : new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
};

const filterTasksByDateRange = (tasks, startDate, endDate) => {
  const rangeStartMs = parseDateBoundary(startDate, false);
  const rangeEndMs = parseDateBoundary(endDate, true);
  if (rangeStartMs === null && rangeEndMs === null) return tasks;

  const isInDateRange = (dateVal) => {
    if (!dateVal) return false;
    const ms = new Date(dateVal).getTime();
    if (Number.isNaN(ms)) return false;
    if (rangeStartMs !== null && ms < rangeStartMs) return false;
    if (rangeEndMs !== null && ms > rangeEndMs) return false;
    return true;
  };

  return tasks.filter(
    (t) => isInDateRange(t.deadline) || isInDateRange(t.scheduledDate)
  );
};

const getManagerWorkspaceTasks = async (user, query = {}) => {
  const agencyId = user.agencyId;
  const userId = user._id;

  const assignedClients = await Client.find({
    agencyId,
    status: { $ne: 'archived' },
    assignedMembers: userId,
  })
    .select('name companyName industry socialPlatforms status logo assignedMembers')
    .populate('assignedMembers', 'name email role profession avatar status')
    .sort('name')
    .lean();

  const allowedClientIds = assignedClients.map((c) => c._id);
  if (
    query.clientId &&
    query.clientId !== 'all' &&
    !allowedClientIds.some((id) => String(id) === String(query.clientId))
  ) {
    throw new ApiError('You are not authorized to view this client workspace', 403);
  }
  const allowedMemberIds = Array.from(
    new Set(
      assignedClients.flatMap((c) =>
        (c.assignedMembers || []).map((m) => String(m._id || m))
      )
    )
  );

  const [allPosts, rawPlans, employees] = await Promise.all([
    allowedClientIds.length
      ? Post.find({
          agencyId,
          isDeleted: { $ne: true },
          clientId: { $in: allowedClientIds },
        })
          .populate('clientId', 'name companyName logo')
          .populate('assignedTo', 'name email role profession avatar')
          .populate('importBatchId', 'campaignName dateRange brandName fileName totalPosts')
          .populate('reviewedBy', 'name email')
          .sort({ deadline: 1, scheduledDate: 1, createdAt: -1 })
          .lean()
      : [],
    allowedClientIds.length
      ? ContentImportBatch.find({
          agencyId,
          clientId: { $in: allowedClientIds },
        })
          .populate('clientId', 'name companyName')
          .sort('-createdAt')
          .lean()
      : [],
    allowedMemberIds.length
      ? User.find({
          agencyId,
          _id: { $in: allowedMemberIds },
          role: { $in: AGENCY_ROLES },
          status: { $ne: 'inactive' },
        })
          .select('name email role profession avatar')
          .sort('name')
          .lean()
      : [],
  ]);

  const postIds = allPosts.map((p) => p._id);
  const latestActivities = postIds.length
    ? await WorkActivity.aggregate([
        { $match: { agencyId, postId: { $in: postIds } } },
        { $sort: { createdAt: -1 } },
        {
          $group: {
            _id: '$postId',
            action: { $first: '$action' },
            comment: { $first: '$comment' },
            createdAt: { $first: '$createdAt' },
          },
        },
      ])
    : [];

  const latestActivityMap = new Map(
    latestActivities.map((act) => [String(act._id), act])
  );

  const enrichedTasks = allPosts.map((t) => {
    const ws = getEffectiveWorkStatus(t);
    return {
      ...t,
      ...deriveTaskStatuses(t),
      workStatus: ws,
      isOverdue: isPostOverdue(t),
      progressPct: getTaskProgressPct(ws, t.stage),
      latestActivity: latestActivityMap.get(String(t._id)) || null,
    };
  });

  const rangeScopedTasks = filterTasksByDateRange(
    enrichedTasks,
    query.startDate,
    query.endDate
  );

  const stats = {
    total: rangeScopedTasks.length,
    pending: rangeScopedTasks.filter((t) => t.workStatus === 'pending').length,
    inProgress: rangeScopedTasks.filter((t) => t.workStatus === 'in_progress').length,
    submitted: rangeScopedTasks.filter((t) => t.workStatus === 'submitted').length,
    approved: rangeScopedTasks.filter((t) => t.workStatus === 'approved').length,
    changesRequested: rangeScopedTasks.filter((t) => t.workStatus === 'changes_requested').length,
    rejected: rangeScopedTasks.filter((t) => t.workStatus === 'rejected').length,
    overdue: rangeScopedTasks.filter((t) => t.isOverdue).length,
  };

  const nowMs = Date.now();
  const riskWindowMs = nowMs + 48 * 60 * 60 * 1000;

  const companyStats = assignedClients.map((cl) => {
    const clId = String(cl._id);
    const clTasks = rangeScopedTasks.filter(
      (t) => t.clientId && String(t.clientId._id || t.clientId) === clId
    );
    const completedTasks = clTasks.filter((t) => t.workStatus === 'approved').length;
    const pendingTasks = clTasks.filter((t) => t.workStatus === 'pending').length;
    const inProgressTasks = clTasks.filter((t) => t.workStatus === 'in_progress').length;
    const submittedTasks = clTasks.filter((t) => t.workStatus === 'submitted').length;
    const changesRequestedTasks = clTasks.filter(
      (t) => t.workStatus === 'changes_requested'
    ).length;
    const rejectedTasks = clTasks.filter((t) => t.workStatus === 'rejected').length;
    const overdueTasks = clTasks.filter((t) => t.isOverdue).length;
    const hasDueSoon = clTasks.some((t) => {
      if (t.workStatus === 'approved' || t.isOverdue) return false;
      const due = t.deadline || t.scheduledDate;
      if (!due) return false;
      const dueMs = new Date(due).getTime();
      return dueMs >= nowMs && dueMs <= riskWindowMs;
    });

    let healthStatus = 'On Track';
    if (overdueTasks > 0) {
      healthStatus = 'Overdue';
    } else if (changesRequestedTasks > 0 || rejectedTasks > 0 || hasDueSoon) {
      healthStatus = 'At Risk';
    }

    const activeMembers = (cl.assignedMembers || []).filter(
      (m) => m && m.status !== 'inactive' && m.role !== ROLES.CLIENT
    );

    const clPlansCount = rawPlans.filter(
      (p) => p.clientId && String(p.clientId._id || p.clientId) === clId
    ).length;

    return {
      client: {
        _id: cl._id,
        name: cl.name,
        companyName: cl.companyName,
        industry: cl.industry,
        socialPlatforms: cl.socialPlatforms,
        logo: cl.logo,
        status: cl.status,
      },
      assignedEmployees: activeMembers,
      totalPlans: clPlansCount,
      totalTasks: clTasks.length,
      completedTasks,
      pendingTasks,
      inProgressTasks,
      submittedTasks,
      overdueTasks,
      progressPct:
        clTasks.length > 0 ? Math.round((completedTasks / clTasks.length) * 100) : 0,
      healthStatus,
    };
  });

  const assignedPlans = rawPlans.map((plan) => {
    const planId = String(plan._id);
    const planTasks = enrichedTasks.filter(
      (t) =>
        t.importBatchId &&
        String(t.importBatchId._id || t.importBatchId) === planId
    );
    const completedTasks = planTasks.filter((t) => t.workStatus === 'approved').length;
    const pendingTasks = planTasks.filter((t) => t.workStatus !== 'approved').length;
    const inProgressTasks = planTasks.filter((t) => t.workStatus === 'in_progress').length;
    const submittedTasks = planTasks.filter((t) => t.workStatus === 'submitted').length;
    const overdueTasks = planTasks.filter((t) => t.isOverdue).length;

    return {
      ...plan,
      totalTasks: planTasks.length > 0 ? planTasks.length : plan.totalPosts || 0,
      completedTasks,
      pendingTasks,
      inProgressTasks,
      submittedTasks,
      overdueTasks,
      progressPct:
        planTasks.length > 0 ? Math.round((completedTasks / planTasks.length) * 100) : 0,
    };
  });

  const onlineIds = getOnlineUserIds(agencyId);
  const monitoringEmployees = employees.map((emp) => {
    const empId = String(emp._id);
    const empTasks = enrichedTasks.filter(
      (t) => t.assignedTo && String(t.assignedTo._id || t.assignedTo) === empId
    );

    const activeTask = empTasks.find(
      (t) =>
        Boolean(t.activeSessionStart) &&
        (!t.activeTimerUserId || String(t.activeTimerUserId) === empId)
    );
    const pausedTask = !activeTask
      ? empTasks.find((t) => {
          const sessions = t.workSessions || [];
          const lastSession = sessions[sessions.length - 1];
          return !t.activeSessionStart && lastSession?.status === 'paused';
        })
      : null;

    const sortedByRecent = [...empTasks].sort((a, b) => {
      const aTime = new Date(a.lastActivityAt || a.updatedAt || 0).getTime();
      const bTime = new Date(b.lastActivityAt || b.updatedAt || 0).getTime();
      return bTime - aTime;
    });

    const focusTask = activeTask || pausedTask || sortedByRecent[0] || null;
    const focusSessions = focusTask?.workSessions || [];
    const lastSession = focusSessions[focusSessions.length - 1];

    let workState = 'idle';
    if (activeTask) {
      workState = 'working';
    } else if (pausedTask) {
      workState = 'paused';
    } else if (focusTask?.workStatus === 'submitted') {
      workState = 'submitted';
    } else if (focusTask?.workStatus === 'approved') {
      workState = 'completed';
    } else if (focusTask?.workStatus === 'in_progress') {
      workState = 'in_progress';
    }

    return {
      employee: emp,
      isOnline: onlineIds.includes(empId),
      workState,
      totalTasks: empTasks.length,
      completedTasks: empTasks.filter((t) => t.workStatus === 'approved').length,
      submittedTasks: empTasks.filter((t) => t.workStatus === 'submitted').length,
      overdueTasks: empTasks.filter((t) => t.isOverdue).length,
      activeTask: focusTask
        ? {
            _id: focusTask._id,
            title: focusTask.title,
            clientName:
              focusTask.clientId?.companyName || focusTask.clientId?.name || 'Client',
            clientId: focusTask.clientId?._id || focusTask.clientId,
            workStatus: focusTask.workStatus,
            progressPct: focusTask.progressPct,
            activeSessionStart: focusTask.activeSessionStart || null,
            startedAt:
              focusTask.activeSessionStart || lastSession?.startedAt || null,
            totalWorkSeconds: focusTask.totalWorkSeconds || 0,
            lastActivityAt: focusTask.lastActivityAt || focusTask.updatedAt || null,
            latestUpdate:
              focusTask.latestActivity?.comment ||
              focusTask.workNotes ||
              (focusTask.latestActivity?.action
                ? focusTask.latestActivity.action.replace(/_/g, ' ')
                : ''),
          }
        : null,
    };
  });

  let filteredTasks = rangeScopedTasks;
  if (query.clientId && query.clientId !== 'all') {
    filteredTasks = filteredTasks.filter(
      (t) => t.clientId && String(t.clientId._id || t.clientId) === String(query.clientId)
    );
  }
  if (query.assignedTo && query.assignedTo !== 'all') {
    filteredTasks = filteredTasks.filter(
      (t) =>
        t.assignedTo && String(t.assignedTo._id || t.assignedTo) === String(query.assignedTo)
    );
  }
  if (query.batchId && query.batchId !== 'all') {
    filteredTasks = filteredTasks.filter(
      (t) =>
        t.importBatchId &&
        String(t.importBatchId._id || t.importBatchId) === String(query.batchId)
    );
  }
  if (query.priority && query.priority !== 'all') {
    filteredTasks = filteredTasks.filter((t) => t.priority === query.priority);
  }
  if (query.workStatus && query.workStatus !== 'all') {
    if (query.workStatus === 'overdue') {
      filteredTasks = filteredTasks.filter((t) => t.isOverdue);
    } else {
      filteredTasks = filteredTasks.filter((t) => t.workStatus === query.workStatus);
    }
  }
  if (query.deadline && query.deadline !== 'all') {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date(startOfToday);
    endOfToday.setHours(23, 59, 59, 999);
    const endOfWeek = new Date(startOfToday);
    endOfWeek.setDate(endOfWeek.getDate() + 7);
    endOfWeek.setHours(23, 59, 59, 999);

    filteredTasks = filteredTasks.filter((t) => {
      const due = t.deadline || t.scheduledDate;
      if (query.deadline === 'no_deadline') return !due;
      if (query.deadline === 'overdue') return t.isOverdue;
      if (!due) return false;
      const dueMs = new Date(due).getTime();
      if (query.deadline === 'today') {
        return dueMs >= startOfToday.getTime() && dueMs <= endOfToday.getTime();
      }
      if (query.deadline === 'this_week') {
        return dueMs >= startOfToday.getTime() && dueMs <= endOfWeek.getTime();
      }
      if (query.deadline === 'upcoming') {
        return dueMs >= startOfToday.getTime();
      }
      return true;
    });
  }
  if (query.search) {
    const q = String(query.search).toLowerCase();
    filteredTasks = filteredTasks.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.description || '').toLowerCase().includes(q) ||
        (t.contentCopy || '').toLowerCase().includes(q) ||
        (t.clientId?.companyName || t.clientId?.name || '').toLowerCase().includes(q) ||
        (t.assignedTo?.name || '').toLowerCase().includes(q)
    );
  }

  const managerDoc = await User.findById(userId)
    .select('activeWorkSessionStart totalWorkSeconds lastWorkActivityAt currentWork')
    .lean();

  return {
    roleView: 'manager',
    assignedClients,
    companyStats,
    assignedPlans,
    assignedEmployees: employees,
    monitoringEmployees,
    tasks: filteredTasks,
    stats,
    personalTimer: {
      activeWorkSessionStart: managerDoc?.activeWorkSessionStart || null,
      totalWorkSeconds: managerDoc?.totalWorkSeconds || 0,
      lastWorkActivityAt: managerDoc?.lastWorkActivityAt || null,
      currentWork: managerDoc?.currentWork || '',
    },
  };
};

/**
 * Employee Workspace: returns assigned companies, assigned content plans, and assigned tasks.
 */
const getMyWorkspaceTasks = async (user, query = {}) => {
  if (user.role === ROLES.MANAGER) {
    return getManagerWorkspaceTasks(user, query);
  }

  const agencyId = user.agencyId;
  const userId = user._id;

  const clientFilter = {
    agencyId,
    status: { $ne: 'archived' },
  };
  if (!isAdminRole(user.role)) {
    clientFilter.assignedMembers = userId;
  }

  const assignedClients = await Client.find(clientFilter)
    .select('name companyName industry socialPlatforms status logo')
    .sort('name')
    .lean();

  const postFilter = {
    agencyId,
    isDeleted: { $ne: true },
    assignedTo: userId,
  };

  if (query.clientId) postFilter.clientId = query.clientId;
  if (query.priority && query.priority !== 'all') postFilter.priority = query.priority;
  if (query.batchId) postFilter.importBatchId = query.batchId;
  if (query.search) {
    const escaped = String(query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    postFilter.$or = [
      { title: { $regex: escaped, $options: 'i' } },
      { description: { $regex: escaped, $options: 'i' } },
      { contentCopy: { $regex: escaped, $options: 'i' } },
    ];
  }

  const tasks = await Post.find(postFilter)
    .populate('clientId', 'name companyName logo')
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
        .populate('clientId', 'name companyName logo')
        .sort('-createdAt')
        .lean()
    : [];

  const enrichedTasks = tasks.map((t) => ({
    ...t,
    ...deriveTaskStatuses(t),
    workStatus: getEffectiveWorkStatus(t),
    isOverdue: isPostOverdue(t),
  }));

  const rangeScopedTasks = filterTasksByDateRange(
    enrichedTasks,
    query.startDate,
    query.endDate
  );

  const stats = {
    total: rangeScopedTasks.length,
    pending: rangeScopedTasks.filter((t) => t.executionStatus === 'pending').length,
    inProgress: rangeScopedTasks.filter((t) => t.executionStatus === 'in_progress').length,
    executionCompleted: rangeScopedTasks.filter((t) => t.executionStatus === 'completed').length,
    submitted: rangeScopedTasks.filter((t) => t.taskApprovalStatus === 'submitted').length,
    underReview: rangeScopedTasks.filter((t) => t.taskApprovalStatus === 'under_review').length,
    revisionRequired: rangeScopedTasks.filter(
      (t) => t.taskApprovalStatus === 'revision_required'
    ).length,
    approved: rangeScopedTasks.filter((t) => t.taskApprovalStatus === 'approved').length,
    changesRequested: rangeScopedTasks.filter(
      (t) => t.taskApprovalStatus === 'revision_required' || t.workStatus === 'changes_requested'
    ).length,
    rejected: rangeScopedTasks.filter((t) => t.taskApprovalStatus === 'rejected').length,
    overdue: rangeScopedTasks.filter((t) => t.isOverdue).length,
  };

  let filteredTasks = rangeScopedTasks;
  if (query.workStatus && query.workStatus !== 'all') {
    if (query.workStatus === 'overdue') {
      filteredTasks = filteredTasks.filter((t) => t.isOverdue);
    } else if (query.workStatus === 'execution_completed') {
      filteredTasks = filteredTasks.filter((t) => t.executionStatus === 'completed');
    } else if (
      query.workStatus === 'revision_required' ||
      query.workStatus === 'changes_requested'
    ) {
      filteredTasks = filteredTasks.filter(
        (t) => t.taskApprovalStatus === 'revision_required' || t.workStatus === 'changes_requested'
      );
    } else if (
      ['not_submitted', 'submitted', 'under_review', 'approved', 'rejected'].includes(
        query.workStatus
      )
    ) {
      filteredTasks = filteredTasks.filter((t) => t.taskApprovalStatus === query.workStatus);
    } else if (['pending', 'in_progress'].includes(query.workStatus)) {
      filteredTasks = filteredTasks.filter((t) => t.executionStatus === query.workStatus);
    } else {
      filteredTasks = filteredTasks.filter((t) => t.workStatus === query.workStatus);
    }
  }

  return {
    assignedClients,
    assignedPlans,
    tasks: filteredTasks,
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
    isWorkerRole(user.role) &&
    (!post.assignedTo || post.assignedTo.toString() !== user._id.toString())
  ) {
    throw new ApiError('You can only update tasks assigned to you', 403);
  }

  if (user.role === ROLES.MANAGER) {
    const assignedClient = post.clientId
      ? await Client.findOne({
          _id: post.clientId,
          agencyId,
          assignedMembers: user._id,
        })
          .select('_id')
          .lean()
      : null;
    if (!assignedClient) {
      throw new ApiError('Managers can only update tasks for their assigned clients', 403);
    }
  }

  const prevWorkStatus = post.workStatus || 'pending';
  const prevStage = post.stage || '';
  const derivedBefore = deriveTaskStatuses(post);
  const prevApprovalStatus = derivedBefore.taskApprovalStatus;
  const prevMediaCount = Array.isArray(post.media) ? post.media.length : 0;
  const now = new Date();
  let action = 'progress_saved';
  let justPosted = false;

  if (data.taskApprovalStatus !== undefined && isWorkerRole(user.role)) {
    throw new ApiError('Employees cannot directly modify approval status', 403);
  }

  if (data.executionStatus !== undefined) {
    const allowedExec = ['pending', 'in_progress', 'completed'];
    if (!allowedExec.includes(data.executionStatus)) {
      throw new ApiError('Invalid executionStatus', 400);
    }
    post.executionStatus = data.executionStatus;
    if (data.executionStatus === 'in_progress') {
      if (post.status === 'planned') post.status = 'draft';
      if (!data.workStatus && post.workStatus === 'pending') {
        post.workStatus = 'in_progress';
      }
      action = 'status_updated';
    } else if (data.executionStatus === 'pending') {
      if (!data.workStatus && post.workStatus !== 'submitted') {
        post.workStatus = 'pending';
      }
      action = 'status_updated';
    } else if (data.executionStatus === 'completed') {
      // Completing execution never auto-approves the task
      if (!data.workStatus && !['submitted', 'approved', 'changes_requested', 'rejected'].includes(post.workStatus)) {
        post.workStatus = 'in_progress';
      }
      action = 'status_updated';
    }
  }

  if (data.workStatus !== undefined) {
    if (isWorkerRole(user.role)) {
      const allowedEmployeeStatuses = ['pending', 'in_progress', 'submitted'];
      if (!allowedEmployeeStatuses.includes(data.workStatus)) {
        throw new ApiError('Employees cannot set approval statuses such as approved or rejected', 403);
      }
    }
    post.workStatus = data.workStatus;
    if (data.workStatus === 'pending') {
      post.executionStatus = 'pending';
      if (!isWorkerRole(user.role) && ['approved', 'rejected', 'changes_requested'].includes(prevWorkStatus)) {
        post.taskApprovalStatus = 'not_submitted';
      }
    } else if (data.workStatus === 'in_progress') {
      post.executionStatus = 'in_progress';
      if (post.status === 'planned') post.status = 'draft';
    } else if (data.workStatus === 'approved' && !isWorkerRole(user.role)) {
      post.executionStatus = 'completed';
      post.taskApprovalStatus = 'approved';
    } else if (data.workStatus === 'changes_requested' && !isWorkerRole(user.role)) {
      post.taskApprovalStatus = 'revision_required';
      if (data.comment) post.reviewFeedback = String(data.comment).trim();
    } else if (data.workStatus === 'rejected' && !isWorkerRole(user.role)) {
      post.taskApprovalStatus = 'rejected';
      if (data.comment) post.reviewFeedback = String(data.comment).trim();
    }

    if (data.workStatus === 'submitted') {
      closeActiveTimerSegment(post, now, 'stopped');
      post.executionStatus = 'completed';
      post.taskApprovalStatus = 'submitted';
      post.submittedAt = now;
      const nextVersion = (post.submissionVersion || 0) + 1;
      post.submissionVersion = nextVersion;
      const mediaPayload = Array.isArray(data.media) ? data.media : post.media || [];
      post.submissions = post.submissions || [];
      post.submissions.push({
        version: nextVersion,
        submittedBy: user._id,
        submittedAt: now,
        notes: data.workNotes !== undefined ? String(data.workNotes) : post.workNotes || '',
        contentCopy: data.contentCopy !== undefined ? String(data.contentCopy) : post.contentCopy || '',
        media: mediaPayload,
      });
      action =
        prevWorkStatus === 'changes_requested' || prevApprovalStatus === 'revision_required'
          ? 'resubmitted'
          : 'submitted';
    } else if (data.workStatus !== prevWorkStatus) {
      action = 'status_updated';
    }
  }

  if (data.workNotes !== undefined) {
    post.workNotes = String(data.workNotes);
  }

  if (data.stage !== undefined) {
    // Posted is terminal: also mark the task Completed (approved) and
    // the post Published so Workspace KPIs/card badges and the
    // Dashboard "Published Posts" card all update together.
    // Employees cannot self-approve via stage (same guard as workStatus).
    const canCompleteViaStage = !isWorkerRole(user.role);
    if (canCompleteViaStage) {
      justPosted = applyStageCompletionSync(post, String(data.stage), {
        prevStage,
        now,
        explicit: {
          workStatus: data.workStatus !== undefined,
          executionStatus: data.executionStatus !== undefined,
          // Stage sync owns status when marking Posted; an explicit
          // status in the same payload only wins on the revert path.
          status: data.status !== undefined && !isPostedStage(String(data.stage)),
        },
      });
      if (justPosted) {
        closeActiveTimerSegment(post, now, 'stopped');
        action = 'published';
      } else {
        action = 'status_updated';
      }
    } else {
      post.stage = String(data.stage).trim();
      action = 'status_updated';
    }
  }

  if (Array.isArray(data.media)) {
    const nextMediaCount = data.media.length;
    post.media = data.media;
    if (!data.workStatus && !data.executionStatus && nextMediaCount !== prevMediaCount) {
      action = nextMediaCount > prevMediaCount ? 'media_uploaded' : 'media_removed';
    }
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

  post.lastActivityAt = now;
  await post.save();

  if (post.workStatus === 'submitted') {
    await TaskApprovalLog.create({
      agencyId,
      clientId: post.clientId,
      postId: post._id,
      employeeId: post.assignedTo || user._id,
      managerId: user._id,
      decision: action === 'resubmitted' ? 'resubmitted' : 'submitted',
      feedback: data.comment || data.workNotes || '',
      submissionVersion: post.submissionVersion || 1,
      previousStatus: prevApprovalStatus,
      newStatus: 'submitted',
    });
  }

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

  emitPlannerActivity(agencyId, {
    type: 'work',
    action,
    postId: post._id.toString(),
    postTitle: post.title,
    actorId: user._id.toString(),
    actorName: user.name,
    workStatus: post.workStatus,
    stage: post.stage,
    status: post.status,
  });

  if (justPosted && post.assignedTo && post.assignedTo.toString() !== user._id.toString()) {
    await notificationService.createNotification({
      agencyId,
      recipientId: post.assignedTo,
      senderId: user._id,
      title: 'Task Posted',
      message: `${user.name} marked "${post.title}" as Posted. Task completed and published.`,
      type: 'post_published',
      relatedPostId: post._id,
      relatedClientId: post.clientId,
    });
  }

  if (post.workStatus === 'submitted') {
    const recipientIds = new Set();

    const admins = await User.find({
      agencyId,
      role: { $in: ADMIN_ROLES },
      status: 'active',
    }).select('_id');
    admins.forEach((a) => recipientIds.add(a._id.toString()));

    if (post.clientId) {
      const client = await Client.findOne({ _id: post.clientId, agencyId })
        .select('assignedMembers')
        .lean();
      if (client?.assignedMembers?.length) {
        const assignedManagers = await User.find({
          _id: { $in: client.assignedMembers },
          agencyId,
          role: ROLES.MANAGER,
          status: 'active',
        }).select('_id');
        assignedManagers.forEach((m) => recipientIds.add(m._id.toString()));
      }
    }

    recipientIds.delete(user._id.toString());

    for (const recipientId of recipientIds) {
      await notificationService.createNotification({
        agencyId,
        recipientId,
        senderId: user._id,
        title: 'Work Submitted for Review',
        message: `${user.name} submitted "${post.title}" for review.`,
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
  const enabled = await isTaskApprovalEnabled(user.agencyId);
  if (!enabled) {
    throw new ApiError('Task Approval workflow is currently disabled by Super Admin', 403);
  }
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
const getAdminMonitoring = async (agencyId, query = {}, requestingUser = null) => {
  const isManager = requestingUser?.role === ROLES.MANAGER;
  const clientQuery = { agencyId, status: { $ne: 'archived' } };
  if (isManager) {
    clientQuery.assignedMembers = requestingUser._id;
  }

  const clients = await Client.find(clientQuery)
    .select('name companyName logo assignedMembers')
    .sort('name')
    .lean();

  const allowedClientIds = clients.map((c) => c._id);
  const allowedMemberIds = Array.from(
    new Set(
      clients.flatMap((c) => (c.assignedMembers || []).map((id) => id.toString()))
    )
  );

  const employeeQuery = {
    agencyId,
    role: { $in: AGENCY_ROLES },
    status: { $ne: 'inactive' },
  };
  if (isManager) {
    employeeQuery._id = { $in: allowedMemberIds };
  }

  const postQuery = { agencyId, isDeleted: { $ne: true } };
  if (isManager) {
    postQuery.clientId = { $in: allowedClientIds };
  }

  const [employees, allPosts] = await Promise.all([
    User.find(employeeQuery)
      .select(
        'name email role profession avatar activeWorkSessionStart totalWorkSeconds lastWorkActivityAt currentWork'
      )
      .sort('name')
      .lean(),
    Post.find(postQuery)
      .select('-activityLog -submissions -description -shotList -contentCopy -notes -hashtags')
      .populate('clientId', 'name companyName logo')
      .populate('assignedTo', 'name email profession')
      .populate('importBatchId', 'campaignName dateRange')
      .populate('reviewedBy', 'name email')
      .sort({ deadline: 1, scheduledDate: 1, updatedAt: -1 })
      .lean(),
  ]);

  const enrichedAll = allPosts.map((p) => ({
    ...p,
    workStatus: getEffectiveWorkStatus(p),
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

  const managerStats = employees
    .filter((emp) => emp.role === ROLES.MANAGER)
    .map((mgr) => {
      const mgrId = mgr._id.toString();
      const mgrClientIds = new Set(
        clients
          .filter((cl) => (cl.assignedMembers || []).some((m) => String(m) === mgrId))
          .map((cl) => cl._id.toString())
      );
      const mgrTasks = enrichedAll.filter(
        (p) => p.clientId && mgrClientIds.has(String(p.clientId._id || p.clientId))
      );
      return {
        manager: mgr,
        clientsCount: mgrClientIds.size,
        total: mgrTasks.length,
        pending: mgrTasks.filter((t) => t.workStatus === 'pending').length,
        inProgress: mgrTasks.filter((t) => t.workStatus === 'in_progress').length,
        submitted: mgrTasks.filter((t) => t.workStatus === 'submitted').length,
        approved: mgrTasks.filter((t) => t.workStatus === 'approved').length,
        changesRequested: mgrTasks.filter((t) => t.workStatus === 'changes_requested').length,
        rejected: mgrTasks.filter((t) => t.workStatus === 'rejected').length,
        overdue: mgrTasks.filter((t) => t.isOverdue).length,
      };
    });

  const companyStats = clients.map((cl) => {
    const clId = cl._id.toString();
    const clTasks = enrichedAll.filter(
      (p) => p.clientId && String(p.clientId._id || p.clientId) === clId
    );
    const approvedCount = clTasks.filter((t) => t.workStatus === 'approved').length;
    return {
      client: { _id: cl._id, name: cl.name, companyName: cl.companyName, logo: cl.logo },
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
    managerStats,
    companyStats,
    clients: clients.map((c) => ({
      _id: c._id,
      name: c.name,
      companyName: c.companyName,
      assignedMembers: (c.assignedMembers || []).map((id) => String(id)),
    })),
    tasks: filteredTasks,
    onlineUserIds: getOnlineUserIds(agencyId),
  };
};

/**
 * Admin reviews an employee's submitted work (approve, reject, request_changes).
 */
const reviewTaskWork = async (postId, { action, feedback = '', checklist = [] }, adminUser) => {
  const agencyId = adminUser.agencyId;
  const enabled = await isTaskApprovalEnabled(agencyId);
  if (!enabled) {
    throw new ApiError('Task Approval workflow is currently disabled by Super Admin', 403);
  }
  const post = await Post.findOne({ _id: postId, agencyId });

  if (!post) {
    throw new ApiError('Task/post not found', 404);
  }

  if (adminUser.role === ROLES.MANAGER) {
    if (!post.clientId) {
      throw new ApiError('Managers can only review tasks for their assigned clients', 403);
    }
    const assignedClient = await Client.findOne({
      _id: post.clientId,
      agencyId,
      assignedMembers: adminUser._id,
    })
      .select('_id')
      .lean();
    if (!assignedClient) {
      throw new ApiError('Managers can only review tasks for their assigned clients', 403);
    }
  }

  const prevWorkStatus = post.workStatus || 'pending';
  const prevApprovalStatus = deriveTaskStatuses(post).taskApprovalStatus;
  let nextWorkStatus;
  let nextApprovalStatus;
  let logDecision;
  let activityAction;
  let notifType;
  let notifTitle;

  if (action === 'under_review') {
    nextWorkStatus = 'submitted';
    nextApprovalStatus = 'under_review';
    logDecision = 'under_review';
    activityAction = 'under_review';
    notifType = null;
    notifTitle = 'Task Under Review';
  } else if (action === 'approve') {
    nextWorkStatus = 'approved';
    nextApprovalStatus = 'approved';
    logDecision = 'approved';
    activityAction = 'approved';
    notifType = 'work_approved';
    notifTitle = 'Work Approved';
    // Move post to draft/ready for client approval or scheduling, never auto-publish
    if (post.status === 'planned') {
      post.status = 'draft';
    }
  } else if (action === 'request_changes' || action === 'revision_required') {
    nextWorkStatus = 'changes_requested';
    nextApprovalStatus = 'revision_required';
    logDecision = 'revision_required';
    activityAction = 'changes_requested';
    notifType = 'work_changes_requested';
    notifTitle = 'Revision Requested on Task';
  } else if (action === 'reject') {
    nextWorkStatus = 'rejected';
    nextApprovalStatus = 'rejected';
    logDecision = 'rejected';
    activityAction = 'rejected';
    notifType = 'work_rejected';
    notifTitle = 'Work Rejected';
  } else {
    throw new ApiError('Invalid review action. Use under_review, approve, request_changes, or reject', 400);
  }

  const now = new Date();
  closeActiveTimerSegment(post, now, 'stopped');
  post.workStatus = nextWorkStatus;
  post.taskApprovalStatus = nextApprovalStatus;
  post.reviewedAt = now;
  post.reviewedBy = adminUser._id;
  post.reviewFeedback = feedback.trim();
  post.lastActivityAt = now;
  await post.save();

  const sanitizedChecklist = Array.isArray(checklist)
    ? checklist
        .filter((item) => item && typeof item.label === 'string' && item.label.trim())
        .map((item) => ({ label: item.label.trim(), checked: Boolean(item.checked) }))
    : [];

  await Promise.all([
    WorkActivity.create({
      agencyId,
      clientId: post.clientId,
      postId: post._id,
      actorId: adminUser._id,
      assigneeId: post.assignedTo,
      action: activityAction,
      previousWorkStatus: prevWorkStatus,
      newWorkStatus: nextWorkStatus,
      comment: feedback.trim(),
    }),
    TaskApprovalLog.create({
      agencyId,
      clientId: post.clientId,
      postId: post._id,
      employeeId: post.assignedTo,
      managerId: adminUser._id,
      decision: logDecision,
      feedback: feedback.trim(),
      checklist: sanitizedChecklist,
      submissionVersion: post.submissionVersion || 1,
      previousStatus: prevApprovalStatus,
      newStatus: nextApprovalStatus,
    }),
  ]);

  emitPlannerActivity(agencyId, {
    type: 'review',
    action: activityAction,
    postId: post._id.toString(),
    postTitle: post.title,
    actorId: adminUser._id.toString(),
    actorName: adminUser.name,
    workStatus: post.workStatus,
    taskApprovalStatus: post.taskApprovalStatus,
  });

  if (post.assignedTo && notifType) {
    await notificationService.createNotification({
      agencyId,
      recipientId: post.assignedTo,
      senderId: adminUser._id,
      title: notifTitle,
      message: feedback.trim()
        ? `${adminUser.name} reviewed "${post.title}": ${feedback.trim()}`
        : `${adminUser.name} marked "${post.title}" as ${nextApprovalStatus.replace('_', ' ')}.`,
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
      role: { $in: AGENCY_ROLES },
      status: { $ne: 'inactive' },
    }),
  ]);

  if (!post) throw new ApiError('Task/post not found', 404);
  if (!assignee) throw new ApiError('Target employee not found in your agency', 404);

  if (adminUser.role === ROLES.MANAGER) {
    const assignedClient = await Client.findOne({
      _id: post.clientId,
      agencyId,
      assignedMembers: adminUser._id,
    })
      .select('assignedMembers')
      .lean();
    if (!assignedClient) {
      throw new ApiError('Managers can only reassign tasks for their assigned clients', 403);
    }
  }

  post.assignedTo = assignee._id;
  post.lastActivityAt = new Date();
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

  emitPlannerActivity(agencyId, {
    type: 'assignment',
    action: 'reassigned',
    postId: post._id.toString(),
    postTitle: post.title,
    actorId: adminUser._id.toString(),
    actorName: adminUser.name,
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
    !isManagementRole(user.role) &&
    (!post.assignedTo || post.assignedTo.toString() !== user._id.toString())
  ) {
    throw new ApiError('Unauthorized to view this task history', 403);
  }

  if (user.role === ROLES.MANAGER) {
    const assignedClient = post.clientId
      ? await Client.findOne({
          _id: post.clientId,
          agencyId: user.agencyId,
          assignedMembers: user._id,
        })
          .select('_id')
          .lean()
      : null;
    if (!assignedClient) {
      throw new ApiError('Managers can only view task history for their assigned clients', 403);
    }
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

/**
 * Get live chronological activity feed for Admin / Super Admin / Manager.
 */
const getLiveActivityFeed = async (agencyId, user, query = {}) => {
  const filter = { agencyId };

  if (user?.role === ROLES.MANAGER) {
    const clients = await Client.find({
      agencyId,
      assignedMembers: user._id,
      status: { $ne: 'archived' },
    })
      .select('_id')
      .lean();
    const clientIds = clients.map((c) => c._id);
    filter.clientId = { $in: clientIds };
  }

  if (query.clientId && query.clientId !== 'all') {
    filter.clientId = query.clientId;
  }
  if (query.employeeId && query.employeeId !== 'all') {
    filter.$or = [{ actorId: query.employeeId }, { assigneeId: query.employeeId }];
  }
  if (query.action && query.action !== 'all') {
    filter.action = query.action;
  }

  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 60, 1), 150);

  return WorkActivity.find(filter)
    .populate('actorId', 'name email role')
    .populate('assigneeId', 'name email')
    .populate('postId', 'title workStatus status scheduledDate')
    .populate('clientId', 'name companyName')
    .sort('-createdAt')
    .limit(limit)
    .lean();
};

/**
 * Manager / Admin Task Approvals Queue: scoped to assigned clients for Managers.
 */
const getTaskApprovals = async (user, query = {}) => {
  const agencyId = user.agencyId;
  const enabled = await isTaskApprovalEnabled(agencyId);
  if (!enabled) {
    throw new ApiError('Task Approval workflow is currently disabled by Super Admin', 403);
  }
  const isManager = user.role === ROLES.MANAGER;
  const clientQuery = { agencyId, status: { $ne: 'archived' } };
  if (isManager) {
    clientQuery.assignedMembers = user._id;
  }

  const clients = await Client.find(clientQuery)
    .select('name companyName logo assignedMembers')
    .sort('name')
    .lean();

  const allowedClientIds = clients.map((c) => c._id);
  if (
    isManager &&
    query.clientId &&
    query.clientId !== 'all' &&
    !allowedClientIds.some((id) => String(id) === String(query.clientId))
  ) {
    throw new ApiError('Managers can only view approvals for their assigned clients', 403);
  }

  const postQuery = {
    agencyId,
    isDeleted: { $ne: true },
  };
  if (isManager) {
    postQuery.clientId = { $in: allowedClientIds };
  }

  const [posts, employees] = await Promise.all([
    isManager && allowedClientIds.length === 0
      ? []
      : Post.find(postQuery)
          .populate('clientId', 'name companyName logo')
          .populate('assignedTo', 'name email role profession avatar')
          .populate('reviewedBy', 'name email')
          .populate('importBatchId', 'campaignName fileName')
          .populate('submissions.submittedBy', 'name email')
          .sort({ submittedAt: -1, updatedAt: -1 })
          .lean(),
    User.find({
      agencyId,
      role: { $in: AGENCY_ROLES },
      status: { $ne: 'inactive' },
    })
      .select('name email role profession')
      .sort('name')
      .lean(),
  ]);

  const enriched = posts
    .map((p) => ({
      ...p,
      ...deriveTaskStatuses(p),
      workStatus: getEffectiveWorkStatus(p),
      isOverdue: isPostOverdue(p),
    }))
    .filter((p) => p.taskApprovalStatus !== 'not_submitted');

  const dateScoped = filterTasksByDateRange(enriched, query.startDate, query.endDate);

  const summary = {
    total: dateScoped.length,
    submitted: dateScoped.filter((t) => t.taskApprovalStatus === 'submitted').length,
    underReview: dateScoped.filter((t) => t.taskApprovalStatus === 'under_review').length,
    revisionRequired: dateScoped.filter((t) => t.taskApprovalStatus === 'revision_required').length,
    approved: dateScoped.filter((t) => t.taskApprovalStatus === 'approved').length,
    rejected: dateScoped.filter((t) => t.taskApprovalStatus === 'rejected').length,
  };

  let filtered = dateScoped;
  if (query.approvalStatus && query.approvalStatus !== 'all') {
    filtered = filtered.filter((t) => t.taskApprovalStatus === query.approvalStatus);
  }
  if (query.clientId && query.clientId !== 'all') {
    filtered = filtered.filter(
      (t) => t.clientId && String(t.clientId._id || t.clientId) === String(query.clientId)
    );
  }
  if (query.assignedTo && query.assignedTo !== 'all') {
    filtered = filtered.filter(
      (t) => t.assignedTo && String(t.assignedTo._id || t.assignedTo) === String(query.assignedTo)
    );
  }
  if (query.search) {
    const q = String(query.search).toLowerCase();
    filtered = filtered.filter(
      (t) =>
        (t.title || '').toLowerCase().includes(q) ||
        (t.clientId?.companyName || t.clientId?.name || '').toLowerCase().includes(q) ||
        (t.assignedTo?.name || '').toLowerCase().includes(q)
    );
  }

  return {
    summary,
    tasks: filtered,
    clients: clients.map((c) => ({ _id: c._id, name: c.name, companyName: c.companyName })),
    employees,
  };
};

/**
 * Immutable Approval Audit Trail & Submission Versions for a specific task.
 */
const getTaskApprovalHistory = async (postId, user) => {
  const post = await Post.findOne({ _id: postId, agencyId: user.agencyId })
    .populate('submissions.submittedBy', 'name email role')
    .lean();

  if (!post) throw new ApiError('Task/post not found', 404);

  if (
    !isManagementRole(user.role) &&
    (!post.assignedTo || post.assignedTo.toString() !== user._id.toString())
  ) {
    throw new ApiError('Unauthorized to view this task approval history', 403);
  }

  if (user.role === ROLES.MANAGER) {
    const assignedClient = post.clientId
      ? await Client.findOne({
          _id: post.clientId,
          agencyId: user.agencyId,
          assignedMembers: user._id,
        })
          .select('_id')
          .lean()
      : null;
    if (!assignedClient) {
      throw new ApiError('Managers can only view approval history for their assigned clients', 403);
    }
  }

  const logs = await TaskApprovalLog.find({ agencyId: user.agencyId, postId })
    .populate('managerId', 'name email role')
    .populate('employeeId', 'name email role')
    .sort('-createdAt')
    .lean();

  return {
    postId: post._id,
    title: post.title,
    ...deriveTaskStatuses(post),
    submissions: [...(post.submissions || [])].sort((a, b) => b.version - a.version),
    logs,
  };
};

/**
 * Personal / Manager Shift Work Timer (start, pause, resume, stop) stored on User.
 * Admins can also pause/stop another team member's personal timer by passing targetUserId.
 */
const controlPersonalTimer = async (action, user, targetUserId = null, currentWork = '') => {
  const validActions = ['start', 'pause', 'resume', 'stop'];
  if (!validActions.includes(action)) {
    throw new ApiError('Invalid timer action. Use start, pause, resume, or stop', 400);
  }

  const agencyId = user.agencyId;
  const resolvedTargetId =
    targetUserId && isAdminRole(user.role) ? targetUserId : user._id;

  const targetUser = await User.findOne({
    _id: resolvedTargetId,
    agencyId,
    status: { $ne: 'inactive' },
  });

  if (!targetUser) {
    throw new ApiError('User not found', 404);
  }

  const now = new Date();
  let activityAction = '';

  if (action === 'start' || action === 'resume') {
    if (targetUser.activeWorkSessionStart) {
      throw new ApiError('Work timer is already running', 400);
    }
    targetUser.activeWorkSessionStart = now;
    targetUser.lastWorkActivityAt = now;
    if (typeof currentWork === 'string' && currentWork.trim()) {
      targetUser.currentWork = currentWork.trim();
      targetUser.currentWorkUpdatedAt = now;
    } else if (!targetUser.currentWork) {
      targetUser.currentWork = 'Managing & Reviewing Team Work';
      targetUser.currentWorkUpdatedAt = now;
    }
    targetUser.workSessions = Array.isArray(targetUser.workSessions)
      ? targetUser.workSessions
      : [];
    targetUser.workSessions.push({
      startedAt: now,
      endedAt: null,
      durationSeconds: 0,
      status: 'active',
      currentWork: targetUser.currentWork || 'Personal Work Session',
    });
    activityAction = action === 'resume' ? 'work_resumed' : 'work_started';
  } else {
    if (!targetUser.activeWorkSessionStart) {
      throw new ApiError('Work timer is not currently running', 400);
    }
    const elapsed = Math.max(
      0,
      Math.floor((now.getTime() - new Date(targetUser.activeWorkSessionStart).getTime()) / 1000)
    );
    targetUser.totalWorkSeconds = (targetUser.totalWorkSeconds || 0) + elapsed;
    targetUser.activeWorkSessionStart = null;
    targetUser.lastWorkActivityAt = now;
    const nextSessionStatus = action === 'stop' ? 'stopped' : 'paused';
    const userSessions = targetUser.workSessions || [];
    for (let i = userSessions.length - 1; i >= 0; i -= 1) {
      if (userSessions[i].status === 'active') {
        userSessions[i].endedAt = now;
        userSessions[i].durationSeconds = elapsed;
        userSessions[i].status = nextSessionStatus;
        break;
      }
    }
    activityAction = action === 'stop' ? 'work_stopped' : 'work_paused';
  }

  await targetUser.save();

  emitPlannerActivity(agencyId, {
    type: 'personal_timer',
    action: activityAction,
    actorId: targetUser._id.toString(),
    actorName: targetUser.name,
    totalWorkSeconds: targetUser.totalWorkSeconds || 0,
    activeWorkSessionStart: targetUser.activeWorkSessionStart,
  });

  return {
    _id: targetUser._id,
    activeWorkSessionStart: targetUser.activeWorkSessionStart,
    totalWorkSeconds: targetUser.totalWorkSeconds || 0,
    lastWorkActivityAt: targetUser.lastWorkActivityAt,
    currentWork: targetUser.currentWork || '',
  };
};

/**
 * Resolve role-scoped client IDs and base Post filter for Works Directory / Timesheet.
 */
const resolveScopedWorkAccess = async (user) => {
  const agencyId = user.agencyId;
  const admin = isAdminRole(user.role);
  const manager = user.role === ROLES.MANAGER;

  if (admin) {
    const [clients, members] = await Promise.all([
      Client.find({ agencyId, status: { $ne: 'archived' } })
        .select('name companyName logo')
        .sort('name')
        .lean(),
      User.find({ agencyId, role: { $ne: ROLES.CLIENT }, status: { $ne: 'inactive' } })
        .select('name email avatar role profession')
        .sort('name')
        .lean(),
    ]);
    return { admin: true, manager: false, allowedClientIds: null, clients, members };
  }

  if (manager) {
    const clients = await Client.find({
      agencyId,
      assignedMembers: user._id,
      status: { $ne: 'archived' },
    })
      .select('name companyName logo assignedMembers')
      .sort('name')
      .lean();
    const allowedClientIds = clients.map((c) => c._id);
    const memberIdSet = new Set([String(user._id)]);
    for (const cl of clients) {
      for (const mid of cl.assignedMembers || []) {
        memberIdSet.add(String(mid));
      }
    }
    const members = await User.find({
      _id: { $in: Array.from(memberIdSet) },
      agencyId,
      role: { $ne: ROLES.CLIENT },
      status: { $ne: 'inactive' },
    })
      .select('name email avatar role profession')
      .sort('name')
      .lean();
    return { admin: false, manager: true, allowedClientIds, clients, members };
  }

  const clients = await Client.find({
    agencyId,
    assignedMembers: user._id,
    status: { $ne: 'archived' },
  })
    .select('name companyName logo')
    .sort('name')
    .lean();

  return { admin: false, manager: false, allowedClientIds: null, clients, members: [] };
};

/**
 * Paginated, role-scoped Task Directory for /works/tasks.
 */
const getTasksDirectory = async (user, query = {}) => {
  const agencyId = user.agencyId;
  const scope = await resolveScopedWorkAccess(user);
  const now = new Date();

  const baseFilter = { agencyId, status: { $ne: 'archived' } };
  if (scope.manager) {
    baseFilter.$or = [
      { clientId: { $in: scope.allowedClientIds } },
      { assignedTo: user._id },
    ];
  } else if (!scope.admin) {
    baseFilter.assignedTo = user._id;
  }

  const filter = { ...baseFilter };
  if (query.clientId && query.clientId !== 'all') {
    if (mongoose.isValidObjectId(query.clientId)) {
      filter.clientId = new mongoose.Types.ObjectId(query.clientId);
    }
  }
  if (
    (scope.admin || scope.manager) &&
    query.assigneeId &&
    query.assigneeId !== 'all'
  ) {
    if (query.assigneeId === 'unassigned') {
      filter.assignedTo = null;
    } else if (mongoose.isValidObjectId(query.assigneeId)) {
      filter.assignedTo = new mongoose.Types.ObjectId(query.assigneeId);
    }
  }

  if (query.startDate || query.endDate) {
    filter.scheduledDate = {};
    if (query.startDate) {
      filter.scheduledDate.$gte = new Date(query.startDate);
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      end.setHours(23, 59, 59, 999);
      filter.scheduledDate.$lte = end;
    }
  }

  if (query.workStatus && query.workStatus !== 'all') {
    if (query.workStatus === 'overdue') {
      filter.scheduledDate = { ...(filter.scheduledDate || {}), $lt: now };
      filter.workStatus = { $nin: ['approved'] };
      filter.status = { $nin: ['published', 'archived'] };
    } else {
      filter.workStatus = query.workStatus;
    }
  } else if (String(query.hideCompleted) === 'true') {
    filter.workStatus = { $nin: ['approved'] };
  }

  if (query.search && String(query.search).trim()) {
    const regex = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ title: regex }, { caption: regex }] },
    ];
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const [tasks, total, summaryAgg] = await Promise.all([
    Post.find(filter)
      .select(
        'title contentType priority workStatus status scheduledDate endDate dueDate activeSessionStart totalWorkSeconds lastActivityAt workSessions clientId assignedTo'
      )
      .populate('clientId', 'name companyName logo')
      .populate('assignedTo', 'name email avatar role profession')
      .sort({ scheduledDate: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Post.countDocuments(filter),
    Post.aggregate([
      { $match: baseFilter },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          pending: {
            $sum: { $cond: [{ $eq: ['$workStatus', 'pending'] }, 1, 0] },
          },
          inProgress: {
            $sum: { $cond: [{ $eq: ['$workStatus', 'in_progress'] }, 1, 0] },
          },
          completed: {
            $sum: { $cond: [{ $eq: ['$workStatus', 'approved'] }, 1, 0] },
          },
          overdue: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $lt: ['$scheduledDate', now] },
                    { $ne: ['$workStatus', 'approved'] },
                    { $ne: ['$status', 'published'] },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);

  const enrichedTasks = tasks.map((t) => {
    const sessions = Array.isArray(t.workSessions) ? t.workSessions : [];
    const firstStartedAt = sessions.length > 0 ? sessions[0].startedAt : null;
    const lastSession = sessions.length > 0 ? sessions[sessions.length - 1] : null;
    const lastEndedAt =
      !t.activeSessionStart && lastSession?.endedAt ? lastSession.endedAt : null;
    const { workSessions: _omit, ...rest } = t;
    return {
      ...rest,
      firstStartedAt,
      lastEndedAt,
      isOverdue:
        Boolean(t.scheduledDate) &&
        new Date(t.scheduledDate) < now &&
        t.workStatus !== 'approved' &&
        t.status !== 'published',
    };
  });

  const s = summaryAgg[0] || {
    total: 0,
    pending: 0,
    inProgress: 0,
    completed: 0,
    overdue: 0,
  };

  return {
    tasks: enrichedTasks,
    summary: {
      total: s.total,
      pending: s.pending,
      inProgress: s.inProgress,
      completed: s.completed,
      overdue: s.overdue,
    },
    clients: scope.clients,
    members: scope.members,
    pagination: {
      page,
      limit,
      total,
      pages: Math.max(1, Math.ceil(total / limit)),
    },
  };
};

/**
 * Paginated, role-scoped Timesheet Logs aggregated from Post.workSessions.
 */
const getTimesheetLogs = async (user, query = {}) => {
  const rawAgencyId = user.agencyId?._id || user.agencyId;
  const rawUserId = user._id?._id || user._id;
  const agencyId = new mongoose.Types.ObjectId(String(rawAgencyId));
  const currentUserId = new mongoose.Types.ObjectId(String(rawUserId));
  const scope = await resolveScopedWorkAccess(user);
  const now = new Date();

  const postMatch = {
    agencyId,
    'workSessions.0': { $exists: true },
  };

  if (scope.manager) {
    postMatch.$or = [
      { clientId: { $in: scope.allowedClientIds } },
      { assignedTo: currentUserId },
      { 'workSessions.employeeId': currentUserId },
    ];
  } else if (!scope.admin) {
    postMatch.$or = [
      { 'workSessions.employeeId': currentUserId },
      { assignedTo: currentUserId },
    ];
  }

  if (query.clientId && query.clientId !== 'all' && mongoose.isValidObjectId(query.clientId)) {
    postMatch.clientId = new mongoose.Types.ObjectId(query.clientId);
  }

  const sessionMatch = {};
  if (!scope.admin && !scope.manager) {
    sessionMatch.$or = [
      { 'workSessions.employeeId': currentUserId },
      { assignedTo: currentUserId },
    ];
  } else if (query.employeeId && query.employeeId !== 'all' && mongoose.isValidObjectId(query.employeeId)) {
    sessionMatch['workSessions.employeeId'] = new mongoose.Types.ObjectId(query.employeeId);
  }

  if (query.status && query.status !== 'all') {
    sessionMatch['workSessions.status'] = query.status;
  }

  if (query.startDate || query.endDate) {
    sessionMatch['workSessions.startedAt'] = {};
    if (query.startDate) {
      sessionMatch['workSessions.startedAt'].$gte = new Date(query.startDate);
    }
    if (query.endDate) {
      const end = new Date(query.endDate);
      end.setHours(23, 59, 59, 999);
      sessionMatch['workSessions.startedAt'].$lte = end;
    }
  }

  const page = Math.max(parseInt(query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 20, 1), 100);
  const skip = (page - 1) * limit;

  const pipeline = [
    { $match: postMatch },
    { $unwind: '$workSessions' },
    ...(Object.keys(sessionMatch).length > 0 ? [{ $match: sessionMatch }] : []),
    {
      $lookup: {
        from: 'users',
        localField: 'workSessions.employeeId',
        foreignField: '_id',
        as: 'empDoc',
      },
    },
    { $unwind: { path: '$empDoc', preserveNullAndEmptyArrays: true } },
    {
      $lookup: {
        from: 'clients',
        localField: 'clientId',
        foreignField: '_id',
        as: 'clientDoc',
      },
    },
    { $unwind: { path: '$clientDoc', preserveNullAndEmptyArrays: true } },
  ];

  if (query.search && String(query.search).trim()) {
    const regex = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    pipeline.push({
      $match: {
        $or: [
          { title: regex },
          { 'clientDoc.name': regex },
          { 'clientDoc.companyName': regex },
          { 'empDoc.name': regex },
        ],
      },
    });
  }

  pipeline.push(
    {
      $addFields: {
        effectiveDurationSeconds: {
          $cond: [
            { $eq: ['$workSessions.status', 'active'] },
            {
              $max: [
                0,
                {
                  $floor: {
                    $divide: [{ $subtract: [now, '$workSessions.startedAt'] }, 1000],
                  },
                },
              ],
            },
            { $ifNull: ['$workSessions.durationSeconds', 0] },
          ],
        },
      },
    },
    { $sort: { 'workSessions.startedAt': -1 } },
    {
      $facet: {
        logs: [
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: '$workSessions._id',
              postId: '$_id',
              taskTitle: '$title',
              client: {
                _id: '$clientDoc._id',
                name: '$clientDoc.name',
                companyName: '$clientDoc.companyName',
                logo: '$clientDoc.logo',
              },
              employee: {
                _id: '$empDoc._id',
                name: '$empDoc.name',
                email: '$empDoc.email',
                avatar: '$empDoc.avatar',
                role: '$empDoc.role',
                profession: '$empDoc.profession',
              },
              startedAt: '$workSessions.startedAt',
              endedAt: '$workSessions.endedAt',
              status: '$workSessions.status',
              durationSeconds: '$effectiveDurationSeconds',
            },
          },
        ],
        summary: [
          {
            $group: {
              _id: null,
              totalSessions: { $sum: 1 },
              totalSeconds: { $sum: '$effectiveDurationSeconds' },
              activeCount: {
                $sum: { $cond: [{ $eq: ['$workSessions.status', 'active'] }, 1, 0] },
              },
            },
          },
        ],
      },
    }
  );

  const [aggResult] = await Post.aggregate(pipeline);
  let logs = aggResult?.logs || [];
  let sum = aggResult?.summary?.[0] || {
    totalSessions: 0,
    totalSeconds: 0,
    activeCount: 0,
  };

  // Also include User.workSessions (personal timer logs) when not filtering by a specific client
  const includePersonalSessions = !query.clientId || query.clientId === 'all';
  if (includePersonalSessions) {
    const userMatch = {
      agencyId,
      'workSessions.0': { $exists: true },
    };
    if (!scope.admin && !scope.manager) {
      userMatch._id = new mongoose.Types.ObjectId(user._id);
    } else if (
      query.employeeId &&
      query.employeeId !== 'all' &&
      mongoose.isValidObjectId(query.employeeId)
    ) {
      userMatch._id = new mongoose.Types.ObjectId(query.employeeId);
    } else if (scope.manager) {
      const allowedIds = [
        new mongoose.Types.ObjectId(user._id),
        ...scope.members.map((m) => new mongoose.Types.ObjectId(m._id)),
      ];
      userMatch._id = { $in: allowedIds };
    }

    const userSessionMatch = {};
    if (query.status && query.status !== 'all') {
      userSessionMatch['workSessions.status'] = query.status;
    }
    if (query.startDate || query.endDate) {
      userSessionMatch['workSessions.startedAt'] = {};
      if (query.startDate) {
        userSessionMatch['workSessions.startedAt'].$gte = new Date(query.startDate);
      }
      if (query.endDate) {
        const end = new Date(query.endDate);
        end.setHours(23, 59, 59, 999);
        userSessionMatch['workSessions.startedAt'].$lte = end;
      }
    }

    const userPipeline = [
      { $match: userMatch },
      { $unwind: '$workSessions' },
      ...(Object.keys(userSessionMatch).length > 0 ? [{ $match: userSessionMatch }] : []),
    ];

    if (query.search && String(query.search).trim()) {
      const regex = new RegExp(
        String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
        'i'
      );
      userPipeline.push({
        $match: {
          $or: [{ name: regex }, { 'workSessions.currentWork': regex }],
        },
      });
    }

    userPipeline.push({
      $project: {
        _id: '$workSessions._id',
        postId: '$_id',
        taskTitle: {
          $cond: [
            { $gt: [{ $strLenCP: { $ifNull: ['$workSessions.currentWork', ''] } }, 0] },
            '$workSessions.currentWork',
            'Personal Work Session',
          ],
        },
        client: { $literal: null },
        employee: {
          _id: '$_id',
          name: '$name',
          email: '$email',
          avatar: '$avatar',
          role: '$role',
          profession: '$profession',
        },
        startedAt: '$workSessions.startedAt',
        endedAt: '$workSessions.endedAt',
        status: '$workSessions.status',
        durationSeconds: {
          $cond: [
            { $eq: ['$workSessions.status', 'active'] },
            {
              $max: [
                0,
                {
                  $floor: {
                    $divide: [{ $subtract: [now, '$workSessions.startedAt'] }, 1000],
                  },
                },
              ],
            },
            { $ifNull: ['$workSessions.durationSeconds', 0] },
          ],
        },
      },
    });

    const personalLogs = await User.aggregate(userPipeline);
    if (personalLogs.length > 0) {
      // Fetch all matching post logs when merging to paginate accurately across both
      const allPostLogs = await Post.aggregate([
        ...pipeline.slice(0, -1),
        {
          $project: {
            _id: '$workSessions._id',
            postId: '$_id',
            taskTitle: '$title',
            client: {
              _id: '$clientDoc._id',
              name: '$clientDoc.name',
              companyName: '$clientDoc.companyName',
              logo: '$clientDoc.logo',
            },
            employee: {
              _id: '$empDoc._id',
              name: '$empDoc.name',
              email: '$empDoc.email',
              avatar: '$empDoc.avatar',
              role: '$empDoc.role',
              profession: '$empDoc.profession',
            },
            startedAt: '$workSessions.startedAt',
            endedAt: '$workSessions.endedAt',
            status: '$workSessions.status',
            durationSeconds: '$effectiveDurationSeconds',
          },
        },
      ]);

      const merged = [...allPostLogs, ...personalLogs].sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );

      sum = {
        totalSessions: merged.length,
        totalSeconds: merged.reduce((acc, r) => acc + (r.durationSeconds || 0), 0),
        activeCount: merged.filter((r) => r.status === 'active').length,
      };
      logs = merged.slice(skip, skip + limit);
    }
  }

  return {
    logs,
    summary: {
      totalSessions: sum.totalSessions,
      totalSeconds: sum.totalSeconds,
      activeCount: sum.activeCount,
    },
    clients: scope.clients,
    members: scope.members,
    pagination: {
      page,
      limit,
      total: sum.totalSessions,
      pages: Math.max(1, Math.ceil(sum.totalSessions / limit)),
    },
  };
};

module.exports = {
  getMyWorkspaceTasks,
  updateTaskWork,
  submitTaskWork,
  controlWorkTimer,
  controlPersonalTimer,
  getAdminMonitoring,
  reviewTaskWork,
  reassignTask,
  getTaskHistory,
  getTaskApprovals,
  getTaskApprovalHistory,
  getEmployeeHistory,
  getLiveActivityFeed,
  getTasksDirectory,
  getTimesheetLogs,
};

const {
  Client,
  User,
  Post,
  ContentImportBatch,
  WorkActivity,
} = require('../models');
const ApiError = require('../utils/ApiError');
const { parseHtmlContentCalendar } = require('./htmlCalendarParser');
const notificationService = require('./notificationService');

/**
 * Resolve suggested assignee for a post based on client's assignedMembers
 * and role hints (videoEditor for video/reel, designer for image/carousel/story).
 */
const suggestAssigneeForPost = (post, client, activeAssignedEmployees) => {
  if (!activeAssignedEmployees || activeAssignedEmployees.length === 0) {
    return null;
  }
  if (activeAssignedEmployees.length === 1) {
    return activeAssignedEmployees[0]._id.toString();
  }

  const formatStr = `${post.contentFormat || ''} ${post.postType || ''}`;
  const isVideo = /reel|video|short|motion|youtube|anim/i.test(formatStr);
  const roleNamesStr = isVideo ? client?.videoEditor : client?.designer;

  if (roleNamesStr) {
    const candidates = roleNamesStr
      .split(/[/,&]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);

    for (const candidate of candidates) {
      const matched = activeAssignedEmployees.find((m) =>
        (m.name || '').toLowerCase().includes(candidate)
      );
      if (matched) return matched._id.toString();
    }
  }

  return activeAssignedEmployees[0]._id.toString();
};

/**
 * Parse uploaded HTML file and return preview + assignment suggestions.
 * Does NOT save posts permanently.
 */
const parseImportPreview = async (file, clientId, agencyId) => {
  if (!file || !file.buffer) {
    throw new ApiError('HTML file is required', 400);
  }

  const parsed = parseHtmlContentCalendar(file.buffer, file.originalname);

  let selectedClient = null;
  let assignedEmployees = [];
  let duplicateBatch = null;

  if (clientId) {
    selectedClient = await Client.findOne({
      _id: clientId,
      agencyId,
      status: { $ne: 'archived' },
    })
      .populate('assignedMembers', 'name email profession status role')
      .lean();

    if (!selectedClient) {
      throw new ApiError('Selected client not found', 404);
    }

    assignedEmployees = (selectedClient.assignedMembers || []).filter(
      (m) => m && m.status !== 'inactive'
    );

    duplicateBatch = await ContentImportBatch.findOne({
      agencyId,
      clientId,
      fileHash: parsed.fileHash,
    })
      .select('campaignName fileName createdAt totalPosts')
      .lean();
  }

  const agencyEmployees = await User.find({
    agencyId,
    role: { $in: ['team_member', 'agency_admin'] },
    status: 'active',
  })
    .select('name email profession role')
    .sort('name')
    .lean();

  const postsWithAssignees = parsed.posts.map((post) => ({
    ...post,
    assignedTo: suggestAssigneeForPost(post, selectedClient, assignedEmployees),
  }));

  const warnings = [...parsed.warnings];
  if (selectedClient && assignedEmployees.length === 0) {
    warnings.push(
      `No employees are currently assigned to ${selectedClient.companyName || selectedClient.name}. Please select an employee for these tasks.`
    );
  }
  if (duplicateBatch) {
    warnings.push(
      `This exact HTML file ("${duplicateBatch.fileName}") was already imported on ${new Date(duplicateBatch.createdAt).toLocaleDateString()}. Confirming again will create duplicate posts unless cancelled.`
    );
  }

  return {
    ...parsed,
    posts: postsWithAssignees,
    warnings,
    duplicateCheck: duplicateBatch
      ? { isDuplicate: true, existingBatch: duplicateBatch }
      : { isDuplicate: false },
    assignedEmployees,
    agencyEmployees,
    requiresAssigneeSelection: Boolean(selectedClient && assignedEmployees.length === 0),
  };
};

/**
 * Confirm and save an imported HTML content plan into ContentImportBatch + Posts.
 */
const confirmImportPlan = async (payload, user) => {
  const agencyId = user.agencyId;
  const {
    clientId,
    fileName,
    fileHash,
    plan = {},
    posts = [],
    allowDuplicate = false,
    assignSelectedEmployeeToClient = false,
    defaultAssigneeId = null,
  } = payload;

  if (!clientId) {
    throw new ApiError('Client/company is required to save the content plan', 400);
  }
  if (!Array.isArray(posts) || posts.length === 0) {
    throw new ApiError('At least one post is required to confirm import', 400);
  }

  const client = await Client.findOne({
    _id: clientId,
    agencyId,
    status: { $ne: 'archived' },
  }).populate('assignedMembers', 'name email role status');

  if (!client) {
    throw new ApiError('Client not found in your agency', 404);
  }

  if (fileHash && !allowDuplicate) {
    const existing = await ContentImportBatch.findOne({
      agencyId,
      clientId,
      fileHash,
    }).lean();
    if (existing) {
      throw new ApiError(
        'This HTML content calendar has already been imported for this client. Enable allowDuplicate to import again.',
        409
      );
    }
  }

  // Validate all referenced assignees belong to this agency
  const requestedAssigneeIds = Array.from(
    new Set(
      [defaultAssigneeId, ...posts.map((p) => p.assignedTo)].filter(Boolean).map(String)
    )
  );

  let validAssigneeMap = new Map();
  if (requestedAssigneeIds.length > 0) {
    const validUsers = await User.find({
      _id: { $in: requestedAssigneeIds },
      agencyId,
      role: { $in: ['team_member', 'agency_admin'] },
      status: { $ne: 'inactive' },
    })
      .select('_id name email role')
      .lean();

    validAssigneeMap = new Map(validUsers.map((u) => [u._id.toString(), u]));
    for (const id of requestedAssigneeIds) {
      if (!validAssigneeMap.has(id)) {
        throw new ApiError('Invalid or unauthorized employee selected for assignment', 400);
      }
    }
  }

  const clientAssignedSet = new Set(
    (client.assignedMembers || []).map((m) => m._id.toString())
  );

  // If client had no assigned members and admin chose a default assignee, optionally link them to client
  if (assignSelectedEmployeeToClient && requestedAssigneeIds.length > 0) {
    await Client.updateOne(
      { _id: client._id, agencyId },
      { $addToSet: { assignedMembers: { $each: requestedAssigneeIds } } }
    );
  } else if (clientAssignedSet.size > 0) {
    // Ensure we don't accidentally assign to an unrelated company's employee unless explicitly chosen
    for (const p of posts) {
      if (p.assignedTo && !clientAssignedSet.has(String(p.assignedTo)) && !assignSelectedEmployeeToClient) {
        // Still allow if admin explicitly picked an agency employee in preview,
        // or add to client if admin confirmed; here we validate agency membership above.
      }
    }
  }

  const batch = await ContentImportBatch.create({
    agencyId,
    clientId: client._id,
    importedBy: user._id,
    fileName: fileName || 'imported-calendar.html',
    fileHash: fileHash || `manual-${Date.now()}`,
    brandName: plan.brandName || client.companyName || client.name,
    campaignName: plan.campaignName || 'Imported Content Plan',
    dateRange: plan.dateRange || '',
    strategyGoals: plan.strategyGoals || '',
    contentMix: plan.contentMix || [],
    weeklyThemes: plan.weeklyThemes || [],
    contentPillars: plan.contentPillars || [],
    keyDates: plan.keyDates || [],
    postingFrequency: plan.postingFrequency || '',
    totalPosts: posts.length,
    warnings: payload.warnings || [],
  });

  const activeClientMembers = (client.assignedMembers || []).filter(
    (m) => m && m.status !== 'inactive'
  );

  const createdPosts = [];
  const activityDocs = [];
  const assigneeCounts = new Map();

  for (const item of posts) {
    const resolvedAssignee =
      item.assignedTo ||
      defaultAssigneeId ||
      suggestAssigneeForPost(item, client, activeClientMembers) ||
      undefined;

    const scheduledDateObj = item.scheduledDate ? new Date(item.scheduledDate) : undefined;
    const validScheduledDate =
      scheduledDateObj && !Number.isNaN(scheduledDateObj.getTime()) ? scheduledDateObj : undefined;

    const deadlineObj = item.deadline ? new Date(item.deadline) : validScheduledDate;
    const validDeadline =
      deadlineObj && !Number.isNaN(deadlineObj.getTime()) ? deadlineObj : undefined;

    const captionText = item.caption || '';
    const captions = {};
    const platforms = Array.isArray(item.platforms) ? item.platforms : [];
    if (captionText && platforms.length > 0) {
      for (const pl of platforms) {
        captions[pl] = captionText;
      }
    } else if (captionText) {
      captions.instagram = captionText;
    }

    const postDoc = await Post.create({
      agencyId,
      clientId: client._id,
      createdBy: user._id,
      assignedTo: resolvedAssignee,
      importBatchId: batch._id,
      title: item.title || 'Untitled Imported Post',
      description: item.description || '',
      contentPillar: item.contentPillar || '',
      contentFormat: item.contentFormat || '',
      contentCopy: captionText,
      postType: item.postType || 'text',
      platforms,
      captions,
      hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
      scheduledDate: validScheduledDate,
      deadline: validDeadline,
      shotList: item.shotList || '',
      onScreenText: item.onScreenText || '',
      cta: item.cta || '',
      weekLabel: item.weekLabel || '',
      priority: ['low', 'medium', 'high', 'urgent'].includes(item.priority)
        ? item.priority
        : 'medium',
      // Imported plans are NEVER auto-published
      status: 'planned',
      approvalStatus: 'pending',
      workStatus: 'pending',
    });

    createdPosts.push(postDoc);

    activityDocs.push({
      agencyId,
      clientId: client._id,
      postId: postDoc._id,
      actorId: user._id,
      assigneeId: resolvedAssignee,
      action: 'imported',
      previousWorkStatus: '',
      newWorkStatus: 'pending',
      comment: `Imported from ${batch.fileName}`,
    });

    if (resolvedAssignee) {
      const key = String(resolvedAssignee);
      assigneeCounts.set(key, (assigneeCounts.get(key) || 0) + 1);
      activityDocs.push({
        agencyId,
        clientId: client._id,
        postId: postDoc._id,
        actorId: user._id,
        assigneeId: resolvedAssignee,
        action: 'assigned',
        previousWorkStatus: 'pending',
        newWorkStatus: 'pending',
        comment: 'Auto-assigned on plan import',
      });
    }
  }

  if (activityDocs.length > 0) {
    await WorkActivity.insertMany(activityDocs);
  }

  // Notify each assigned employee
  for (const [empId, count] of assigneeCounts.entries()) {
    await notificationService.createNotification({
      agencyId,
      recipientId: empId,
      senderId: user._id,
      title: 'New Content Plan Assigned',
      message: `${count} new task(s) from "${batch.campaignName}" for ${client.companyName || client.name} have been assigned to you.`,
      type: 'plan_imported',
      relatedClientId: client._id,
    });
  }

  return {
    batch,
    createdCount: createdPosts.length,
    posts: createdPosts,
  };
};

/**
 * List imported content batches for an agency.
 */
const getImportBatches = async (agencyId, query = {}) => {
  const filter = { agencyId };
  if (query.clientId) filter.clientId = query.clientId;

  const batches = await ContentImportBatch.find(filter)
    .populate('clientId', 'name companyName')
    .populate('importedBy', 'name email')
    .sort('-createdAt')
    .lean();

  return batches;
};

module.exports = {
  parseImportPreview,
  confirmImportPlan,
  getImportBatches,
};

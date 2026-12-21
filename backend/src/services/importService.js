const {
  Client,
  User,
  Post,
  ContentImportBatch,
  WorkActivity,
  ImportMappingProfile,
} = require('../models');
const ApiError = require('../utils/ApiError');
const { parseHtmlContentCalendar } = require('./htmlCalendarParser');
const aiSettingsService = require('./aiSettingsService');
const { fetchPublicWebpage } = require('../utils/safeUrlFetcher');
const notificationService = require('./notificationService');
const { AGENCY_ROLES, ROLES } = require('../constants/roles');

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
 * Shared enrichment helper for both HTML file uploads and URL fetches.
 * Matches reusable ImportMappingProfile, checks duplicates, and suggests assignees.
 */
const buildImportPreviewContext = async ({
  sourceBuffer,
  sourceLabel,
  sectionHint = '',
  clientId,
  agencyId,
  forceAi = false,
  extraMeta = {},
}) => {
  const aiRuntimeConfig = await aiSettingsService.getDecryptedAiRuntimeConfig(agencyId);
  let parsed = await parseHtmlContentCalendar(sourceBuffer, sourceLabel, {
    sectionHint,
    forceAi,
    aiRuntimeConfig,
    agencyId,
  });

  let matchedProfile = null;
  if (!forceAi && parsed.structureSignature && parsed.rawKeys.length > 0) {
    const profile = await ImportMappingProfile.findOne({
      agencyId,
      structureSignature: parsed.structureSignature,
    }).lean();

    if (profile && profile.fieldMappings) {
      matchedProfile = {
        _id: profile._id,
        name: profile.name,
        strategy: profile.strategy,
        usageCount: profile.usageCount,
      };
      parsed = await parseHtmlContentCalendar(sourceBuffer, sourceLabel, {
        savedFieldMappings: profile.fieldMappings,
        sectionHint,
      });
    }
  }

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

    const dupOr = [{ fileHash: parsed.fileHash }];
    if (extraMeta.sourceUrl) {
      dupOr.push({ fileName: extraMeta.sourceUrl });
    }
    duplicateBatch = await ContentImportBatch.findOne({
      agencyId,
      clientId,
      $or: dupOr,
    })
      .select('campaignName fileName createdAt totalPosts')
      .lean();
  }

  const agencyEmployees = await User.find({
    agencyId,
    role: { $in: AGENCY_ROLES },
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
      `This exact content calendar ("${duplicateBatch.fileName}") was already imported on ${new Date(duplicateBatch.createdAt).toLocaleDateString()}. Confirming again will create duplicate posts unless cancelled.`
    );
  }

  return {
    ...parsed,
    ...extraMeta,
    matchedProfile,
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
 * Parse uploaded HTML file and return preview + assignment suggestions.
 * Does NOT save posts permanently.
 */
const parseImportPreview = async (file, clientId, agencyId, { forceAi = false } = {}) => {
  if (!file || !file.buffer) {
    throw new ApiError('HTML file is required', 400);
  }

  return buildImportPreviewContext({
    sourceBuffer: file.buffer,
    sourceLabel: file.originalname,
    clientId,
    agencyId,
    forceAi,
  });
};

/**
 * Fetch a public webpage URL safely, parse its HTML/JS/JSON content calendar,
 * and return the preview without saving permanently.
 */
const parseUrlPreview = async ({
  url,
  fragment = '',
  clientId,
  agencyId,
  forceAi = false,
  fetchImpl,
  lookupFn,
}) => {
  const fetched = await fetchPublicWebpage(url, {
    fragment,
    fetchImpl,
    lookupFn,
  });

  const sourceBuffer = fetched.contentType.includes('json')
    ? Buffer.from(`<script type="application/json">${fetched.html}</script>`, 'utf8')
    : fetched.buffer;

  return buildImportPreviewContext({
    sourceBuffer,
    sourceLabel: fetched.canonicalUrl,
    sectionHint: fetched.fragment,
    clientId,
    agencyId,
    forceAi,
    extraMeta: {
      sourceUrl: fetched.canonicalUrl,
      sourceFragment: fetched.fragment,
    },
  });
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
      role: { $in: AGENCY_ROLES },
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

  if (user?.role === ROLES.MANAGER) {
    if (!clientAssignedSet.has(user._id.toString())) {
      throw new ApiError('Managers can only import calendars for their assigned clients', 403);
    }
    for (const id of requestedAssigneeIds) {
      if (!clientAssignedSet.has(id)) {
        throw new ApiError(
          'Managers can only assign imported tasks to team members assigned to this client',
          403
        );
      }
    }
  }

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

    const scheduledEndDateObj = item.scheduledEndDate ? new Date(item.scheduledEndDate) : undefined;
    const validScheduledEndDate =
      scheduledEndDateObj && !Number.isNaN(scheduledEndDateObj.getTime())
        ? scheduledEndDateObj
        : undefined;

    const unmappedSummary =
      item.unmappedFields && Object.keys(item.unmappedFields).length > 0
        ? Object.entries(item.unmappedFields)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n')
        : '';

    const languageNote = item.language ? `Language: ${item.language}` : '';
    const mediaNote =
      Array.isArray(item.mediaReferences) && item.mediaReferences.length > 0
        ? `Media References: ${item.mediaReferences.join(', ')}`
        : '';
    const combinedNotes = [item.notes || '', languageNote, mediaNote, unmappedSummary]
      .filter(Boolean)
      .join('\n\n');

    const postDoc = await Post.create({
      agencyId,
      clientId: client._id,
      createdBy: user._id,
      assignedTo: resolvedAssignee,
      importBatchId: batch._id,
      title: item.title || 'Untitled Imported Post',
      description: item.description || '',
      contentPillar: item.contentPillar || '',
      contentPillarSubtype: item.contentPillarSubtype || '',
      contentFormat: item.contentFormat || '',
      contentCopy: captionText,
      postType: item.postType || 'text',
      platforms,
      captions,
      hashtags: Array.isArray(item.hashtags) ? item.hashtags : [],
      scheduledDate: validScheduledDate,
      scheduledEndDate: validScheduledEndDate,
      deadline: validDeadline,
      shotList: item.shotList || '',
      onScreenText: item.onScreenText || '',
      cta: item.cta || '',
      weekLabel: item.weekLabel || '',
      stage: item.stage || '',
      notes: combinedNotes,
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

  // Save or update reusable ImportMappingProfile if requested
  let savedProfile = null;
  if (
    payload.saveMappingProfile !== false &&
    payload.structureSignature &&
    payload.fieldMappings &&
    Array.isArray(payload.rawKeys) &&
    payload.rawKeys.length > 0
  ) {
    const profileName =
      payload.profileName?.trim() ||
      `${client.companyName || client.name} (${payload.strategy || 'auto'})`;

    savedProfile = await ImportMappingProfile.findOneAndUpdate(
      { agencyId, structureSignature: payload.structureSignature },
      {
        $set: {
          name: profileName,
          strategy: payload.strategy || 'static_table',
          rawKeys: payload.rawKeys,
          fieldMappings: payload.fieldMappings,
          createdBy: user._id,
          lastUsedAt: new Date(),
        },
        $inc: { usageCount: 1 },
      },
      { upsert: true, new: true }
    );
  }

  return {
    batch,
    savedProfile,
    createdCount: createdPosts.length,
    posts: createdPosts,
  };
};

/**
 * List saved mapping profiles for an agency.
 */
const getMappingProfiles = async (agencyId) => {
  return ImportMappingProfile.find({ agencyId })
    .sort('-lastUsedAt')
    .lean();
};

/**
 * Delete a saved mapping profile.
 */
const deleteMappingProfile = async (id, agencyId) => {
  const deleted = await ImportMappingProfile.findOneAndDelete({ _id: id, agencyId });
  if (!deleted) {
    throw new ApiError('Mapping profile not found', 404);
  }
  return deleted;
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
  parseUrlPreview,
  confirmImportPlan,
  getImportBatches,
  getMappingProfiles,
  deleteMappingProfile,
};

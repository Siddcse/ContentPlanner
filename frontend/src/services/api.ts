import api from '@/lib/axios';

// Auth
export const authApi = {
  login: async (data: { email: string; password: string }) => {
    const res = await api.post('/auth/login', data);
    return res.data;
  },
  register: async (data: {
    name: string;
    email: string;
    password: string;
    agencyName: string;
  }) => {
    const res = await api.post('/auth/register', data);
    return res.data;
  },
  logout: async () => {
    const res = await api.post('/auth/logout');
    return res.data;
  },
  getMe: async () => {
    const res = await api.get('/auth/me');
    return res.data;
  },
  forgotPassword: async (data: { email: string }) => {
    const res = await api.post('/auth/forgot-password', data);
    return res.data;
  },
  resetPassword: async (token: string, data: { password: string }) => {
    const res = await api.post(`/auth/reset-password/${token}`, data);
    return res.data;
  },
  inviteTeamMember: async (data: {
    name: string;
    email: string;
    password?: string;
    role?: string;
    profession?: string;
    phone?: string;
    mode?: 'invite' | 'manual';
  }) => {
    const res = await api.post('/auth/invite-team', data);
    return res.data;
  },
  inviteClient: async (data: {
    name: string;
    email: string;
    password?: string;
    clientId: string;
  }) => {
    const res = await api.post('/auth/invite-client', data);
    return res.data;
  },
  updateProfile: async (data: {
    name?: string;
    email?: string;
    salutation?: string;
    phone?: string;
    phoneCode?: string;
    country?: string;
    language?: string;
    gender?: string;
    address?: string;
    emailNotifications?: boolean;
    googleCalendarEnabled?: boolean;
    password?: string;
    avatar?: string;
    dateOfBirth?: string | null;
    joiningDate?: string | null;
  }) => {
    const res = await api.put('/auth/profile', data);
    return res.data;
  },
  changePassword: async (data: {
    currentPassword: string;
    newPassword: string;
  }) => {
    const res = await api.put('/auth/password', data);
    return res.data;
  },
};

// Clients
export const clientsApi = {
  getClients: async (params?: Record<string, unknown>) => {
    const res = await api.get('/clients', { params });
    return res.data;
  },
  getClient: async (id: string) => {
    const res = await api.get(`/clients/${id}`);
    return res.data;
  },
  createClient: async (data: Record<string, unknown>) => {
    const res = await api.post('/clients', data);
    return res.data;
  },
  bulkImport: async (clients: Array<Record<string, unknown>>) => {
    const res = await api.post('/clients/bulk', { clients });
    return res.data;
  },
  updateClient: async (id: string, data: Record<string, unknown>) => {
    const res = await api.put(`/clients/${id}`, data);
    return res.data;
  },
  deleteClient: async (id: string, permanent = false) => {
    const res = await api.delete(`/clients/${id}`, {
      params: permanent ? { permanent: 'true' } : undefined,
    });
    return res.data;
  },
  uploadLogo: async (id: string, file: File) => {
    const fd = new FormData();
    fd.append('logo', file);
    const res = await api.post(`/clients/${id}/logo`, fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
  deleteLogo: async (id: string) => {
    const res = await api.delete(`/clients/${id}/logo`);
    return res.data;
  },
};

// Posts
export const postsApi = {
  getPosts: async (params?: Record<string, unknown>) => {
    const res = await api.get('/posts', { params });
    return res.data;
  },
  getPost: async (id: string) => {
    const res = await api.get(`/posts/${id}`);
    return res.data;
  },
  createPost: async (data: Record<string, unknown>) => {
    const res = await api.post('/posts', data);
    return res.data;
  },
  updatePost: async (id: string, data: Record<string, unknown>) => {
    const res = await api.put(`/posts/${id}`, data);
    return res.data;
  },
  deletePost: async (id: string) => {
    const res = await api.delete(`/posts/${id}`);
    return res.data;
  },
  bulkDeletePosts: async (ids: string[]) => {
    const res = await api.post('/posts/bulk-delete', { ids });
    return res.data;
  },
  restorePosts: async (ids: string[]) => {
    const res = await api.post('/posts/restore', { ids });
    return res.data;
  },
  permanentDeletePosts: async (ids: string[]) => {
    const res = await api.post('/posts/permanent-delete', { ids });
    return res.data;
  },
  bulkReassignPosts: async (payload: {
    ids?: string[];
    fromUserId?: string;
    toUserId: string;
  }) => {
    const res = await api.post('/posts/bulk-reassign', payload);
    return res.data;
  },
  updatePostStatus: async (id: string, status: string) => {
    const res = await api.patch(`/posts/${id}/status`, { status });
    return res.data;
  },
  submitForApproval: async (id: string) => {
    const res = await api.post(`/posts/${id}/submit-approval`);
    return res.data;
  },
};

// Calendar
export const calendarApi = {
  getCalendarEvents: async (params?: Record<string, unknown>) => {
    const res = await api.get('/calendar/events', { params });
    return res.data;
  },
  reschedulePost: async (
    id: string,
    data: { scheduledDate: string; scheduledTime?: string }
  ) => {
    const res = await api.patch(`/calendar/${id}/reschedule`, data);
    return res.data;
  },
};

// Media
export const mediaApi = {
  uploadMedia: async (formData: FormData) => {
    const res = await api.post('/media/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data;
  },
  getMedia: async (params?: Record<string, unknown>) => {
    const res = await api.get('/media', { params });
    return res.data;
  },
  deleteMedia: async (id: string) => {
    const res = await api.delete(`/media/${id}`);
    return res.data;
  },
};

// Approvals
export const approvalsApi = {
  getApprovals: async (params?: Record<string, unknown>) => {
    const res = await api.get('/approvals', { params });
    return res.data;
  },
  approvePost: async (postId: string, feedback?: string) => {
    const res = await api.post(`/approvals/${postId}/approve`, { feedback });
    return res.data;
  },
  rejectPost: async (postId: string, feedback: string) => {
    const res = await api.post(`/approvals/${postId}/reject`, { feedback });
    return res.data;
  },
  requestRevision: async (postId: string, feedback: string) => {
    const res = await api.post(`/approvals/${postId}/revision`, { feedback });
    return res.data;
  },
};

// Comments
export const commentsApi = {
  getComments: async (postId: string) => {
    const res = await api.get(`/posts/${postId}/comments`);
    return res.data;
  },
  createComment: async (
    postId: string,
    data: { message: string; parentCommentId?: string | null }
  ) => {
    const res = await api.post(`/posts/${postId}/comments`, data);
    return res.data;
  },
};

// Notifications
export const notificationsApi = {
  getNotifications: async (params?: Record<string, unknown>) => {
    const res = await api.get('/notifications', { params });
    return res.data;
  },
  markAsRead: async (id: string) => {
    const res = await api.patch(`/notifications/${id}/read`);
    return res.data;
  },
  markAllAsRead: async () => {
    const res = await api.patch('/notifications/read-all');
    return res.data;
  },
};

// Reports
export const reportsApi = {
  getOverview: async (params?: { startDate?: string; endDate?: string; [key: string]: unknown }) => {
    const res = await api.get('/reports/overview', { params });
    return res.data;
  },
  getClients: async (params?: { startDate?: string; endDate?: string; [key: string]: unknown }) => {
    const res = await api.get('/reports/clients', { params });
    return res.data;
  },
  getPlatforms: async (params?: { startDate?: string; endDate?: string; [key: string]: unknown }) => {
    const res = await api.get('/reports/platforms', { params });
    return res.data;
  },
  getClientReport: async (clientId: string, params?: Record<string, unknown>) => {
    const res = await api.get(`/reports/clients/${clientId}`, { params });
    return res.data;
  },
  getPlatformReport: async (params?: Record<string, unknown>) => {
    const res = await api.get('/reports/platforms', { params });
    return res.data;
  },
  getTasks: async (params?: Record<string, unknown>) => {
    const res = await api.get('/reports/tasks', { params });
    return res.data;
  },
  getTimelogs: async (params?: Record<string, unknown>) => {
    const res = await api.get('/reports/timelogs', { params });
    return res.data;
  },
};

// Publishing
export const publishingApi = {
  getPublishingLogs: async (params?: Record<string, unknown>) => {
    const res = await api.get('/publishing/logs', { params });
    return res.data;
  },
  simulatePublish: async (postId: string) => {
    const res = await api.post(`/publishing/${postId}/simulate`);
    return res.data;
  },
  schedulePost: async (
    postId: string,
    data: { scheduledDate: string; scheduledTime?: string }
  ) => {
    const res = await api.post(`/publishing/${postId}/schedule`, data);
    return res.data;
  },
  retryPublish: async (postId: string) => {
    const res = await api.post(`/publishing/${postId}/retry`);
    return res.data;
  },
};

// Team
export const teamApi = {
  getTeam: async () => {
    const res = await api.get('/team');
    return res.data;
  },
  getMember: async (id: string) => {
    const res = await api.get(`/team/${id}`);
    return res.data;
  },
  updateMember: async (id: string, data: Record<string, unknown>) => {
    const res = await api.patch(`/team/${id}`, data);
    return res.data;
  },
  deactivateMember: async (id: string) => {
    const res = await api.delete(`/team/${id}`);
    return res.data;
  },
  bulkImport: async (employees: Array<Record<string, unknown>>) => {
    const res = await api.post('/team/bulk', { employees });
    return res.data;
  },
};

// Social Accounts
export const socialAccountsApi = {
  getAccounts: async (clientId?: string) => {
    const res = await api.get('/social-accounts', {
      params: clientId ? { clientId } : undefined,
    });
    return res.data;
  },
  createAccount: async (data: Record<string, unknown>) => {
    const res = await api.post('/social-accounts', data);
    return res.data;
  },
  updateAccount: async (id: string, data: Record<string, unknown>) => {
    const res = await api.put(`/social-accounts/${id}`, data);
    return res.data;
  },
  deleteAccount: async (id: string) => {
    const res = await api.delete(`/social-accounts/${id}`);
    return res.data;
  },
};

// Agency
export const agencyApi = {
  getAgency: async () => {
    const res = await api.get('/agency');
    return res.data;
  },
  getFeatures: async () => {
    const res = await api.get('/agency/features');
    return res.data;
  },
  updateAgency: async (data: {
    agencyName?: string;
    email?: string;
    phone?: string;
    website?: string;
    description?: string;
    address?: string;
    logo?: string;
    taskApprovalEnabled?: boolean;
    managerLiveTimelineEnabled?: boolean;
  }) => {
    const res = await api.put('/agency', data);
    return res.data;
  },
  getAiSettings: async () => {
    const res = await api.get('/agency/ai-settings');
    return res.data;
  },
  getAiUsage: async (params?: {
    mode?: 'all' | 'day' | 'month' | 'year' | 'range';
    date?: string;
    month?: number;
    year?: number;
    startDate?: string;
    endDate?: string;
  }) => {
    const res = await api.get('/agency/ai-settings/usage', { params });
    return res.data;
  },
  updateAiSettings: async (data: {
    aiEnabled?: boolean;
    autoFallbackEnabled?: boolean;
    monthlyTokenLimit?: number;
    taskRouting?: {
      calendarExtraction?: { providerId: string; modelId: string };
      fallbackModel?: { providerId: string; modelId: string };
    };
  }) => {
    const res = await api.put('/agency/ai-settings', data);
    return res.data;
  },
  upsertAiProvider: async (data: {
    providerId: string;
    name: string;
    apiKey?: string;
    isActive?: boolean;
  }) => {
    const res = await api.post('/agency/ai-settings/providers', data);
    return res.data;
  },
  deleteAiProvider: async (providerId: string) => {
    const res = await api.delete(`/agency/ai-settings/providers/${providerId}`);
    return res.data;
  },
  testAiProvider: async (providerId: string) => {
    const res = await api.post(`/agency/ai-settings/providers/${providerId}/test`);
    return res.data;
  },
  fetchAvailableAiModels: async (providerId: string) => {
    const res = await api.get(`/agency/ai-settings/providers/${providerId}/available-models`);
    return res.data;
  },
  addAiModel: async (
    providerId: string,
    data: {
      label: string;
      modelId: string;
      inputPricePer1M?: number;
      outputPricePer1M?: number;
      enabled?: boolean;
    }
  ) => {
    const res = await api.post(`/agency/ai-settings/providers/${providerId}/models`, data);
    return res.data;
  },
  updateAiModel: async (
    providerId: string,
    modelId: string,
    data: {
      label?: string;
      inputPricePer1M?: number;
      outputPricePer1M?: number;
      enabled?: boolean;
    }
  ) => {
    const res = await api.patch(
      `/agency/ai-settings/providers/${providerId}/models/${encodeURIComponent(modelId)}`,
      data
    );
    return res.data;
  },
  deleteAiModel: async (providerId: string, modelId: string) => {
    const res = await api.delete(
      `/agency/ai-settings/providers/${providerId}/models/${encodeURIComponent(modelId)}`
    );
    return res.data;
  },
  updateBusinessAddresses: async (
    businessAddresses: Array<{
      _id?: string;
      location: string;
      address: string;
      country: string;
      taxName?: string;
      isDefault?: boolean;
    }>
  ) => {
    const res = await api.put('/agency/settings/business-addresses', {
      businessAddresses,
    });
    return res.data;
  },
  updateTaskSettings: async (data: {
    daysBeforeDueDate?: number;
    sendOnDueDate?: boolean;
    daysAfterDueDate?: number;
    defaultTaskStatus?: string;
    taskboardDefaultLength?: number;
    clientVisibility?: Record<string, boolean>;
    taskApprovalEnabled?: boolean;
    managerLiveTimelineEnabled?: boolean;
  }) => {
    const res = await api.put('/agency/settings/task-settings', data);
    return res.data;
  },
  getRolesPermissions: async () => {
    const res = await api.get('/agency/settings/roles-permissions');
    return res.data;
  },
  updateRolesPermissions: async (
    permissions: Record<string, Record<string, Record<string, string>>>
  ) => {
    const res = await api.put('/agency/settings/roles-permissions', {
      permissions,
    });
    return res.data;
  },
  getBackups: async () => {
    const res = await api.get('/agency/settings/backups');
    return res.data;
  },
  updateBackupSchedule: async (data: {
    enabled: boolean;
    frequency: 'daily' | 'weekly' | 'monthly';
    scheduledTime: string;
    autoDeleteAfterDays: number;
  }) => {
    const res = await api.put('/agency/settings/backups/schedule', data);
    return res.data;
  },
  createManualBackup: async () => {
    const res = await api.post('/agency/settings/backups/run');
    return res.data;
  },
  downloadBackupBlob: async () => {
    const res = await api.get('/agency/settings/backups/download', {
      responseType: 'blob',
      timeout: 120000,
    });
    return res.data as Blob;
  },
  getNotificationSettings: async () => {
    const res = await api.get('/agency/settings/notifications');
    return res.data;
  },
  updateNotificationSettings: async (data: Record<string, unknown>) => {
    const res = await api.put('/agency/settings/notifications', data);
    return res.data;
  },
  sendTestNotificationEmail: async (to?: string) => {
    const res = await api.post('/agency/settings/notifications/test-email', {
      ...(to ? { to } : {}),
    });
    return res.data;
  },
  sendTestSlackNotification: async () => {
    const res = await api.post('/agency/settings/notifications/test-slack');
    return res.data;
  },
};

// HTML Content Calendar Imports
export const importsApi = {
  parseHtml: async (formData: FormData) => {
    const res = await api.post('/imports/parse', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 180000,
    });
    return res.data;
  },
  fetchUrl: async (data: {
    url: string;
    fragment?: string;
    clientId?: string;
    forceAi?: boolean;
  }) => {
    const res = await api.post('/imports/fetch-url', data, {
      timeout: 180000,
    });
    return res.data;
  },
  confirmImport: async (data: Record<string, unknown>) => {
    const res = await api.post('/imports/confirm', data, {
      timeout: 90000,
    });
    return res.data;
  },
  getBatches: async (params?: Record<string, unknown>) => {
    const res = await api.get('/imports/batches', { params });
    return res.data;
  },
  downloadTemplate: async (format: 'excel' | 'word' | 'pdf') => {
    const res = await api.get(`/imports/templates/${format}`, {
      responseType: 'blob',
    });
    return res.data as Blob;
  },
  getProfiles: async () => {
    const res = await api.get('/imports/profiles');
    return res.data;
  },
  deleteProfile: async (id: string) => {
    const res = await api.delete(`/imports/profiles/${id}`);
    return res.data;
  },
};

// Employee Workspace & Admin Work Monitoring
export const workApi = {
  getMyTasks: async (params?: Record<string, unknown>) => {
    const res = await api.get('/work/my-tasks', { params });
    return res.data;
  },
  bulkImportTasks: async (tasks: Array<Record<string, unknown>>) => {
    const res = await api.post('/work/tasks/bulk', { tasks });
    return res.data;
  },
  bulkImportTimesheet: async (logs: Array<Record<string, unknown>>) => {
    const res = await api.post('/work/timesheet/bulk', { logs });
    return res.data;
  },
  clearTimesheet: async () => {
    const res = await api.delete('/work/timesheet');
    return res.data;
  },
  bulkImportProjects: async (projects: Array<Record<string, unknown>>) => {
    const res = await api.post('/work/projects/bulk', { projects });
    return res.data;
  },
  updateTaskStatus: async (postId: string, data: Record<string, unknown>) => {
    const res = await api.patch(`/work/tasks/${postId}/status`, data);
    return res.data;
  },
  submitTask: async (postId: string, data: Record<string, unknown>) => {
    const res = await api.post(`/work/tasks/${postId}/submit`, data);
    return res.data;
  },
  controlTimer: async (
    postId: string,
    action: 'start' | 'pause' | 'resume' | 'stop'
  ) => {
    const res = await api.post(`/work/tasks/${postId}/timer`, { action });
    return res.data;
  },
  controlMyTimer: async (
    action: 'start' | 'pause' | 'resume' | 'stop',
    options?: { userId?: string; currentWork?: string }
  ) => {
    const res = await api.post('/work/my-timer', {
      action,
      ...(options || {}),
    });
    return res.data;
  },
  getLiveFeed: async (params?: Record<string, unknown>) => {
    const res = await api.get('/work/live-feed', { params });
    return res.data;
  },
  getTasksDirectory: async (params?: Record<string, unknown>) => {
    const res = await api.get('/work/tasks', { params });
    return res.data;
  },
  getTimesheet: async (params?: Record<string, unknown>) => {
    const res = await api.get('/work/timesheet', { params });
    return res.data;
  },
  getTimesheetFilters: async () => {
    const res = await api.get('/work/timesheet/filters');
    return res.data;
  },
  getProjects: async (params?: Record<string, unknown>) => {
    const res = await api.get('/work/projects', { params });
    return res.data;
  },
  getProjectReport: async (projectId: string) => {
    const res = await api.get(`/work/projects/${encodeURIComponent(projectId)}`);
    return res.data;
  },
  deleteProject: async (payload: {
    importBatchId?: string | null;
    clientId?: string;
    startDate?: string | null;
    endDate?: string | null;
    permanent?: boolean;
  }) => {
    const res = await api.post('/work/projects/delete', payload);
    return res.data;
  },
  getMonitoring: async (params?: Record<string, unknown>) => {
    const res = await api.get('/work/monitoring', { params });
    return res.data;
  },
  reviewTask: async (
    postId: string,
    data: {
      action: 'under_review' | 'approve' | 'reject' | 'request_changes';
      feedback?: string;
      checklist?: Array<{ label: string; checked: boolean }>;
    }
  ) => {
    const res = await api.post(`/work/tasks/${postId}/review`, data);
    return res.data;
  },
  getTaskApprovals: async (params?: Record<string, unknown>) => {
    const res = await api.get('/work/approvals', { params });
    return res.data;
  },
  getTaskApprovalHistory: async (postId: string) => {
    const res = await api.get(`/work/tasks/${postId}/approval-history`);
    return res.data;
  },
  reassignTask: async (postId: string, assignedTo: string) => {
    const res = await api.patch(`/work/tasks/${postId}/assign`, { assignedTo });
    return res.data;
  },
  getTaskHistory: async (postId: string) => {
    const res = await api.get(`/work/tasks/${postId}/history`);
    return res.data;
  },
  getEmployeeHistory: async (employeeId: string) => {
    const res = await api.get(`/work/employees/${employeeId}/history`);
    return res.data;
  },
};

export const {
  login,
  register,
  logout,
  getMe,
  forgotPassword,
  resetPassword,
  inviteTeamMember,
  inviteClient,
  updateProfile,
  changePassword,
} = authApi;
export const { getClients, getClient, createClient, updateClient, deleteClient } = clientsApi;
export const {
  getPosts,
  getPost,
  createPost,
  updatePost,
  deletePost,
  updatePostStatus,
  submitForApproval,
} = postsApi;
export const { getCalendarEvents, reschedulePost } = calendarApi;
export const { uploadMedia, getMedia, deleteMedia } = mediaApi;
export const { getApprovals, approvePost, rejectPost, requestRevision } = approvalsApi;
export const { getComments, createComment } = commentsApi;
export const { getNotifications, markAsRead, markAllAsRead } = notificationsApi;
export const { getOverview, getClientReport, getPlatformReport } = reportsApi;
export const { getPublishingLogs, simulatePublish, schedulePost, retryPublish } = publishingApi;
export const { getTeam, getMember, updateMember, deactivateMember } = teamApi;
export const { getAccounts, createAccount, updateAccount, deleteAccount } = socialAccountsApi;
export const { getAgency, updateAgency } = agencyApi;

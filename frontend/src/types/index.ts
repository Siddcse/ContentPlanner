export type UserRole =
  | 'super_admin'
  | 'agency_admin'
  | 'manager'
  | 'editor_designer'
  | 'team_member'
  | 'client';
export type UserStatus = 'active' | 'inactive' | 'invited';
export type SubscriptionPlan = 'free' | 'starter' | 'professional' | 'enterprise';
export type Platform = 'instagram' | 'facebook' | 'linkedin' | 'twitter' | 'pinterest' | 'youtube' | 'other';
export type PostType = 'image' | 'video' | 'carousel' | 'story' | 'reel' | 'text';
export type PostStatus =
  | 'idea'
  | 'planned'
  | 'draft'
  | 'scheduled'
  | 'published'
  | 'cancelled'
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'revision_requested'
  | 'publishing'
  | 'failed';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'revision_requested';
export type ApprovalAction = 'approved' | 'rejected' | 'revision_requested';
export type WorkStatus =
  | 'pending'
  | 'in_progress'
  | 'submitted'
  | 'approved'
  | 'changes_requested'
  | 'rejected';
export type ExecutionStatus = 'pending' | 'in_progress' | 'completed';
export type TaskApprovalStatus =
  | 'not_submitted'
  | 'submitted'
  | 'under_review'
  | 'revision_required'
  | 'approved'
  | 'rejected';
export type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface User {
  _id: string;
  publicId?: string;
  employeeNumber?: number | null;
  name: string;
  email: string;
  role: UserRole;
  agencyId: string;
  clientId?: string;
  avatar?: string;
  phone?: string;
  salutation?: string;
  phoneCode?: string;
  country?: string;
  language?: string;
  gender?: string;
  address?: string;
  emailNotifications?: boolean;
  googleCalendarEnabled?: boolean;
  profession?: string;
  department?: string;
  location?: string;
  bio?: string;
  skills?: string;
  portfolioUrl?: string;
  hourlyRate?: number | null;
  hourlyRateCurrency?: string;
  currentWork?: string;
  currentWorkUpdatedAt?: string;
  activeWorkSessionStart?: string | null;
  totalWorkSeconds?: number;
  lastWorkActivityAt?: string | null;
  assignedWork?: string;
  assignedWorkAt?: string;
  lastLogin?: string;
  dateOfBirth?: string | null;
  joiningDate?: string | null;
  slackMemberId?: string;
  maritalStatus?: string;
  anniversaryDate?: string | null;
  emergencyContacts?: Array<{
    _id?: string;
    name: string;
    relationship?: string;
    phone: string;
    email?: string;
    address?: string;
  }>;
  documents?: Array<{
    _id?: string;
    name: string;
    type?: string;
    url?: string;
    uploadedAt?: string;
  }>;
  reportingTo?:
    | Pick<User, '_id' | 'publicId' | 'name' | 'email' | 'avatar' | 'profession' | 'department' | 'role'>
    | string
    | null;
  status: UserStatus;
  createdAt: string;
}

export interface EmployeeTaskSummary {
  total: number;
  openTasks: number;
  pending: number;
  inProgress: number;
  submitted: number;
  approved: number;
  changesRequested: number;
  rejected: number;
  overdue: number;
}

export interface EmployeeDetail extends User {
  assignedClients?: Array<Pick<Client, '_id' | 'publicId' | 'name' | 'companyName' | 'logo' | 'status'>>;
  reportingTeam?: Array<Pick<User, '_id' | 'publicId' | 'name' | 'email' | 'avatar' | 'profession' | 'department' | 'role'>>;
  taskSummary?: EmployeeTaskSummary;
  workSessions?: Array<{
    _id?: string;
    startedAt: string;
    endedAt?: string | null;
    durationSeconds?: number;
    status?: 'active' | 'paused' | 'stopped';
    currentWork?: string;
  }>;
}

export interface Agency {
  _id: string;
  agencyName: string;
  ownerId: string;
  email: string;
  logo?: string;
  subscriptionPlan: SubscriptionPlan;
  status: 'active' | 'inactive' | 'suspended';
  taskApprovalEnabled?: boolean;
  managerLiveTimelineEnabled?: boolean;
  createdAt: string;
}

export interface Client {
  _id: string;
  publicId?: string;
  agencyId: string;
  name: string;
  companyName?: string;
  email: string;
  phone?: string;
  salutation?: string;
  phoneCode?: string;
  country?: string;
  language?: string;
  gender?: string;
  address?: string;
  emailNotifications?: boolean;
  googleCalendarEnabled?: boolean;
  industry?: string;
  tg?: string;
  designer?: string;
  videoEditor?: string;
  smmLead?: string;
  website?: string;
  description?: string;
  logo?: string;
  brandColors?: string[];
  assignedMembers?: string[];
  addedBy?: Pick<User, '_id' | 'name' | 'email' | 'role' | 'avatar' | 'profession'> | string | null;
  socialPlatforms?: Platform[];
  status: 'active' | 'inactive' | 'archived';
  createdAt: string;
}

export interface SocialAccount {
  _id: string;
  agencyId: string;
  clientId: string;
  platform: Platform;
  accountName: string;
  username?: string;
  profileImage?: string;
  connectionStatus: 'manual' | 'connected' | 'disconnected' | 'expired';
  externalAccountId?: string;
  createdAt: string;
}

export interface PostMediaItem {
  url: string;
  publicId?: string;
  type: string;
  thumbnail?: string;
}

export interface Post {
  _id: string;
  agencyId: string;
  clientId: string;
  createdBy: string | Pick<User, '_id' | 'name' | 'email'>;
  assignedTo?: string;
  assignedBy?: string | Pick<User, '_id' | 'name' | 'email'> | null;
  assignedAt?: string | null;
  title: string;
  description?: string;
  category?: string;
  contentPillar?: string;
  contentPillarSubtype?: string;
  contentFormat?: string;
  contentCopy?: string;
  deptLead?: string;
  stage?: string;
  liveUrl?: string;
  notes?: string;
  postType: PostType;
  platforms: Platform[];
  captions: Record<string, string>;
  media: PostMediaItem[];
  hashtags: string[];
  scheduledDate?: string;
  scheduledEndDate?: string;
  goLiveDate?: string;
  scheduledTime?: string;
  publishedAt?: string;
  status: PostStatus;
  approvalStatus: ApprovalStatus;
  importBatchId?: string | ContentImportBatch;
  priority?: TaskPriority;
  deadline?: string;
  shotList?: string;
  onScreenText?: string;
  cta?: string;
  weekLabel?: string;
  workStatus?: WorkStatus;
  executionStatus?: ExecutionStatus;
  taskApprovalStatus?: TaskApprovalStatus;
  publishingStatus?: string;
  submissionVersion?: number;
  submissions?: TaskSubmissionVersion[];
  workNotes?: string;
  submittedAt?: string;
  reviewedAt?: string;
  reviewedBy?: string | User;
  reviewFeedback?: string;
  workSessions?: WorkSession[];
  activeSessionStart?: string | null;
  activeTimerUserId?: string | null;
  totalWorkSeconds?: number;
  lastActivityAt?: string | null;
  activityLog?: Array<{
    _id?: string;
    action: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
    details?: string;
    changes?: WorkFieldChange[];
    createdAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface TaskSubmissionVersion {
  _id?: string;
  version: number;
  submittedBy?: string | User;
  submittedAt: string;
  notes?: string;
  contentCopy?: string;
  media?: Array<{
    url?: string;
    publicId?: string;
    type?: string;
    thumbnail?: string;
    fileName?: string;
  }>;
}

export interface TaskApprovalLogItem {
  _id: string;
  agencyId: string;
  clientId?: string;
  postId: string;
  employeeId?: string | User;
  managerId?: string | User;
  decision:
    | 'submitted'
    | 'resubmitted'
    | 'under_review'
    | 'approved'
    | 'revision_required'
    | 'rejected';
  feedback?: string;
  checklist?: Array<{ label: string; checked: boolean }>;
  submissionVersion: number;
  previousStatus: string;
  newStatus: string;
  createdAt: string;
}

export interface WorkSession {
  _id?: string;
  employeeId: string | User;
  startedAt: string;
  endedAt?: string | null;
  durationSeconds: number;
  status: 'active' | 'paused' | 'stopped';
}

export interface WorkFieldChange {
  field: string;
  label: string;
  previousValue?: unknown;
  newValue?: unknown;
}

export interface ContentImportBatch {
  _id: string;
  agencyId: string;
  clientId: string | Client;
  importedBy: string | User;
  fileName: string;
  fileHash: string;
  brandName?: string;
  campaignName?: string;
  dateRange?: string;
  strategyGoals?: string;
  contentMix?: string[];
  weeklyThemes?: Array<{ week: string; theme: string; focus?: string }>;
  contentPillars?: string[];
  keyDates?: Array<{ date: string; label: string }>;
  postingFrequency?: string;
  totalPosts: number;
  warnings?: string[];
  createdAt: string;
}

export interface ParsedImportPost {
  tempId: string;
  title: string;
  scheduledDate: string | null;
  scheduledEndDate?: string | null;
  rawDate?: string;
  postType: PostType;
  contentFormat?: string;
  contentPillar?: string;
  contentPillarSubtype?: string;
  description?: string;
  shotList?: string;
  onScreenText?: string;
  caption?: string;
  hashtags: string[];
  cta?: string;
  platforms: Platform[];
  weekLabel?: string;
  stage?: string;
  status?: string;
  language?: string;
  mediaReferences?: string[];
  notes?: string;
  unmappedFields?: Record<string, string>;
  originalSourceFields?: Record<string, string>;
  sourceLocation?: string;
  extractionMethod?: string;
  confidenceScore?: number;
  validationWarnings?: string[];
  isDuplicate?: boolean;
  priority: TaskPriority;
  assignedTo?: string | null;
  missingFields: string[];
  needsReview: boolean;
}

export interface ParsedImportPreview {
  fileName: string;
  fileHash: string;
  sourceUrl?: string;
  sourceFragment?: string;
  strategy?: 'static_table' | 'static_cards' | 'embedded_json' | 'script_ast' | 'ai_fallback';
  structureSignature?: string;
  rawKeys?: string[];
  rawRecords?: Array<Record<string, string>>;
  fieldMappings?: Record<string, string>;
  unrecognizedKeys?: string[];
  detectedYear?: number | null;
  detectedMonth?: string | null;
  monthYearDetected?: boolean;
  duplicateCount?: number;
  skippedRecords?: Array<{
    tempId: string;
    reason: string;
    sourceLocation?: string;
    originalSourceFields?: Record<string, string>;
  }>;
  matchedProfile?: {
    _id: string;
    name: string;
    strategy: string;
    usageCount: number;
  } | null;
  plan: {
    brandName: string;
    campaignName: string;
    dateRange: string;
    strategyGoals: string;
    contentMix: string[];
    weeklyThemes: Array<{ week: string; theme: string; focus?: string }>;
    contentPillars: string[];
    keyDates: Array<{ date: string; label: string }>;
    postingFrequency: string;
  };
  totalPosts: number;
  contentTypeBreakdown: Record<string, number>;
  posts: ParsedImportPost[];
  warnings: string[];
  duplicateCheck: {
    isDuplicate: boolean;
    existingBatch?: {
      campaignName?: string;
      fileName: string;
      createdAt: string;
      totalPosts: number;
    };
  };
  assignedEmployees: Array<Pick<User, '_id' | 'name' | 'email' | 'profession' | 'status' | 'role'>>;
  agencyEmployees: Array<Pick<User, '_id' | 'name' | 'email' | 'profession' | 'role'>>;
  requiresAssigneeSelection: boolean;
}

export interface WorkActivity {
  _id: string;
  agencyId: string;
  clientId?: string | Client;
  postId: string | Post;
  actorId: string | User;
  assigneeId?: string | User;
  action: string;
  previousWorkStatus?: string;
  newWorkStatus?: string;
  comment?: string;
  metadata?: {
    changes?: WorkFieldChange[];
    totalWorkSeconds?: number;
    activeSessionStart?: string | null;
  };
  createdAt: string;
}

export type PostWithDetails = Post & {
  client?: Client;
  creator?: User;
  assignee?: User;
};

export interface Media {
  _id: string;
  agencyId: string;
  clientId?: string;
  uploadedBy: string;
  fileName: string;
  fileType: string;
  fileSize?: number;
  cloudinaryUrl: string;
  thumbnailUrl?: string;
  createdAt: string;
}

export interface Approval {
  _id: string;
  agencyId: string;
  clientId: string;
  postId: string;
  reviewedBy: string;
  action: ApprovalAction;
  feedback?: string;
  previousStatus?: string;
  newStatus?: string;
  reviewedAt: string;
  createdAt: string;
}

export interface Comment {
  _id: string;
  agencyId: string;
  postId: string;
  userId: string | User;
  message: string;
  isInternal?: boolean;
  parentCommentId: string | null;
  replies?: Comment[];
  createdAt: string;
}

export interface Notification {
  _id: string;
  agencyId: string;
  recipientId: string;
  senderId?: string;
  title: string;
  message: string;
  type: string;
  isRead: boolean;
  relatedPostId?: string;
  relatedClientId?: string;
  createdAt: string;
}

export interface PublishingLog {
  _id: string;
  agencyId: string;
  postId: string;
  platform: Platform;
  status: 'pending' | 'publishing' | 'published' | 'failed';
  errorMessage?: string;
  publishedUrl?: string;
  publishedAt?: string;
  createdAt: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  pagination?: {
    page: number;
    limit: number;
    total: number;
  };
}

export interface DashboardStats {
  totalClients: number;
  totalPosts: number;
  scheduledPosts: number;
  pendingApprovals: number;
  approvedPosts: number;
  publishedPosts: number;
  rejectedPosts: number;
}

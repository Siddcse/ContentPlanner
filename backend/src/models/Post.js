const mongoose = require('mongoose');

const PLATFORM_ENUM = ['instagram', 'facebook', 'linkedin', 'twitter', 'pinterest', 'youtube', 'other'];

const PostSchema = new mongoose.Schema(
  {
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agency',
      required: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: false,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    title: {
      type: String,
      required: true,
    },
    description: {
      type: String,
      default: '',
    },
    category: {
      type: String,
      default: 'General',
    },
    contentPillar: {
      type: String,
      trim: true,
      default: '',
    },
    contentPillarSubtype: {
      type: String,
      trim: true,
      default: '',
    },
    contentFormat: {
      type: String,
      trim: true,
      default: '',
    },
    contentCopy: {
      type: String,
      default: '',
    },
    deptLead: {
      type: String,
      trim: true,
      default: '',
    },
    stage: {
      type: String,
      trim: true,
      default: '',
    },
    liveUrl: {
      type: String,
      trim: true,
      default: '',
    },
    notes: {
      type: String,
      default: '',
    },
    postType: {
      type: String,
      enum: ['image', 'video', 'carousel', 'story', 'reel', 'text'],
      default: 'text',
    },
    platforms: [
      {
        type: String,
        enum: PLATFORM_ENUM,
      },
    ],
    captions: {
      type: mongoose.Schema.Types.Mixed,
    },
    media: [
      {
        url: { type: String },
        publicId: { type: String },
        type: { type: String },
        thumbnail: { type: String },
      },
    ],
    hashtags: {
      type: [String],
    },
    scheduledDate: {
      type: Date,
    },
    scheduledEndDate: {
      type: Date,
    },
    goLiveDate: {
      type: Date,
    },
    scheduledTime: {
      type: String,
    },
    publishedAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: [
        'idea',
        'planned',
        'draft',
        'scheduled',
        'published',
        'cancelled',
        'pending_approval',
        'approved',
        'rejected',
        'revision_requested',
        'publishing',
        'failed',
      ],
      default: 'planned',
    },
    approvalStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'revision_requested'],
      default: 'pending',
    },
    importBatchId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ContentImportBatch',
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    deadline: {
      type: Date,
    },
    shotList: {
      type: String,
      default: '',
    },
    onScreenText: {
      type: String,
      default: '',
    },
    cta: {
      type: String,
      default: '',
    },
    weekLabel: {
      type: String,
      trim: true,
      default: '',
    },
    workStatus: {
      type: String,
      enum: ['pending', 'in_progress', 'submitted', 'approved', 'changes_requested', 'rejected'],
      default: 'pending',
    },
    executionStatus: {
      type: String,
      enum: ['pending', 'in_progress', 'completed'],
      default: 'pending',
    },
    taskApprovalStatus: {
      type: String,
      enum: [
        'not_submitted',
        'submitted',
        'under_review',
        'revision_required',
        'approved',
        'rejected',
      ],
      default: 'not_submitted',
    },
    publishingStatus: {
      type: String,
      default: 'planned',
    },
    submissionVersion: {
      type: Number,
      default: 0,
    },
    submissions: [
      {
        version: { type: Number, required: true },
        submittedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
        submittedAt: { type: Date, default: Date.now },
        notes: { type: String, default: '' },
        contentCopy: { type: String, default: '' },
        media: [
          {
            url: { type: String },
            publicId: { type: String },
            type: { type: String },
            thumbnail: { type: String },
            fileName: { type: String },
          },
        ],
      },
    ],
    workNotes: {
      type: String,
      default: '',
    },
    submittedAt: {
      type: Date,
    },
    reviewedAt: {
      type: Date,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewFeedback: {
      type: String,
      default: '',
    },
    workSessions: [
      {
        employeeId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
        startedAt: { type: Date, required: true },
        endedAt: { type: Date, default: null },
        durationSeconds: { type: Number, default: 0 },
        status: {
          type: String,
          enum: ['active', 'paused', 'stopped'],
          default: 'active',
        },
      },
    ],
    activeSessionStart: {
      type: Date,
      default: null,
    },
    activeTimerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    totalWorkSeconds: {
      type: Number,
      default: 0,
    },
    lastActivityAt: {
      type: Date,
      default: null,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
    deletedAt: {
      type: Date,
    },
    deletedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    activityLog: [
      {
        action: { type: String, required: true },
        actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        actorName: { type: String, default: '' },
        actorRole: { type: String, default: '' },
        details: { type: String, default: '' },
        changes: [
          {
            field: { type: String },
            label: { type: String },
            previousValue: { type: mongoose.Schema.Types.Mixed },
            newValue: { type: mongoose.Schema.Types.Mixed },
          },
        ],
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

PostSchema.pre('save', function syncPublishingStatus() {
  if (this.status) {
    this.publishingStatus = this.status;
  }
});

// Compound index on agencyId, clientId, status, scheduledDate
PostSchema.index({ agencyId: 1, clientId: 1, status: 1, scheduledDate: 1 });
PostSchema.index({ agencyId: 1, assignedTo: 1, workStatus: 1, deadline: 1 });
PostSchema.index({ agencyId: 1, importBatchId: 1 });
PostSchema.index({ agencyId: 1, isDeleted: 1, activeTimerUserId: 1, activeSessionStart: 1 });
PostSchema.index({ agencyId: 1, isDeleted: 1, deadline: 1, scheduledDate: 1 });
// Automatically purge soft-deleted Trash posts after 30 days
PostSchema.index(
  { deletedAt: 1 },
  {
    expireAfterSeconds: 30 * 24 * 60 * 60,
    partialFilterExpression: { isDeleted: true },
  }
);

module.exports = mongoose.model('Post', PostSchema);

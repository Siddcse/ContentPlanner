const mongoose = require('mongoose');

const WorkActivitySchema = new mongoose.Schema(
  {
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agency',
      required: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
    },
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assigneeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    action: {
      type: String,
      enum: [
        'imported',
        'assigned',
        'reassigned',
        'status_updated',
        'media_uploaded',
        'media_removed',
        'progress_saved',
        'work_started',
        'work_paused',
        'work_resumed',
        'work_stopped',
        'plan_updated',
        'published',
        'submitted',
        'under_review',
        'approved',
        'changes_requested',
        'rejected',
        'resubmitted',
        'note_added',
      ],
      required: true,
    },
    previousWorkStatus: {
      type: String,
      default: '',
    },
    newWorkStatus: {
      type: String,
      default: '',
    },
    comment: {
      type: String,
      default: '',
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  { timestamps: true }
);

WorkActivitySchema.index({ agencyId: 1, createdAt: -1 });
WorkActivitySchema.index({ agencyId: 1, clientId: 1, createdAt: -1 });
WorkActivitySchema.index({ agencyId: 1, postId: 1, createdAt: -1 });
WorkActivitySchema.index({ agencyId: 1, assigneeId: 1, createdAt: -1 });
WorkActivitySchema.index({ agencyId: 1, actorId: 1, createdAt: -1 });

module.exports = mongoose.model('WorkActivity', WorkActivitySchema);

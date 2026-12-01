const mongoose = require('mongoose');

const NotificationSchema = new mongoose.Schema(
  {
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agency',
      required: true,
    },
    recipientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    title: {
      type: String,
      required: true,
    },
    message: {
      type: String,
      required: true,
    },
    type: {
      type: String,
      enum: [
        'client_added',
        'team_invited',
        'post_assigned',
        'approval_submitted',
        'post_approved',
        'post_rejected',
        'revision_requested',
        'post_scheduled',
        'post_published',
        'publishing_failed',
        'plan_imported',
        'work_submitted',
        'work_approved',
        'work_rejected',
        'work_changes_requested',
      ],
      required: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    relatedPostId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
    },
    relatedClientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
    },
  },
  { timestamps: true }
);

// Index on recipientId + isRead + agencyId
NotificationSchema.index({ recipientId: 1, isRead: 1, agencyId: 1 });

module.exports = mongoose.model('Notification', NotificationSchema);

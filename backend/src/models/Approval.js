const mongoose = require('mongoose');

const ApprovalSchema = new mongoose.Schema(
  {
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agency',
      required: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
      required: true,
    },
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: ['approved', 'rejected', 'revision_requested'],
      required: true,
    },
    feedback: {
      type: String,
    },
    previousStatus: {
      type: String,
    },
    newStatus: {
      type: String,
    },
    reviewedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Index on postId + agencyId
ApprovalSchema.index({ postId: 1, agencyId: 1 });

module.exports = mongoose.model('Approval', ApprovalSchema);

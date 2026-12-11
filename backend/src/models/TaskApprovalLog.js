const mongoose = require('mongoose');

const TaskApprovalLogSchema = new mongoose.Schema(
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
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    decision: {
      type: String,
      enum: [
        'submitted',
        'resubmitted',
        'under_review',
        'approved',
        'revision_required',
        'rejected',
      ],
      required: true,
    },
    feedback: {
      type: String,
      default: '',
    },
    checklist: [
      {
        label: { type: String, required: true },
        checked: { type: Boolean, default: false },
      },
    ],
    submissionVersion: {
      type: Number,
      default: 1,
    },
    previousStatus: {
      type: String,
      default: 'not_submitted',
    },
    newStatus: {
      type: String,
      required: true,
    },
  },
  { timestamps: true }
);

TaskApprovalLogSchema.index({ agencyId: 1, postId: 1, createdAt: -1 });
TaskApprovalLogSchema.index({ agencyId: 1, employeeId: 1, createdAt: -1 });
TaskApprovalLogSchema.index({ agencyId: 1, managerId: 1, createdAt: -1 });

// Enforce immutability: approval audit trail records cannot be modified or deleted
const preventMutation = function preventMutation() {
  throw new Error('TaskApprovalLog records are immutable and cannot be modified or deleted');
};
TaskApprovalLogSchema.pre('updateOne', preventMutation);
TaskApprovalLogSchema.pre('updateMany', preventMutation);
TaskApprovalLogSchema.pre('findOneAndUpdate', preventMutation);
TaskApprovalLogSchema.pre('deleteOne', preventMutation);
TaskApprovalLogSchema.pre('deleteMany', preventMutation);
TaskApprovalLogSchema.pre('findOneAndDelete', preventMutation);

module.exports = mongoose.model('TaskApprovalLog', TaskApprovalLogSchema);

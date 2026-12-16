const mongoose = require('mongoose');

const AgencySchema = new mongoose.Schema(
  {
    agencyName: {
      type: String,
      required: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    email: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
    },
    website: {
      type: String,
    },
    description: {
      type: String,
    },
    logo: {
      type: String,
    },
    address: {
      type: String,
    },
    subscriptionPlan: {
      type: String,
      enum: ['free', 'starter', 'professional', 'enterprise'],
      default: 'free',
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'suspended'],
      default: 'active',
    },
    taskApprovalEnabled: {
      type: Boolean,
      default: false,
    },
    managerLiveTimelineEnabled: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

// Index on ownerId
AgencySchema.index({ ownerId: 1 });

module.exports = mongoose.model('Agency', AgencySchema);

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
    aiSettings: {
      aiEnabled: { type: Boolean, default: true },
      autoFallbackEnabled: { type: Boolean, default: true },
      monthlyTokenLimit: { type: Number, default: 0 },
      providers: [
        {
          providerId: { type: String, required: true },
          name: { type: String, required: true },
          apiKeyEncrypted: { type: String, default: '' },
          apiKeyMasked: { type: String, default: '' },
          isActive: { type: Boolean, default: true },
          lastTestedAt: { type: Date, default: null },
          lastTestStatus: { type: String, enum: ['ok', 'error', null], default: null },
          lastTestMessage: { type: String, default: '' },
          models: [
            {
              label: { type: String, required: true },
              modelId: { type: String, required: true },
              inputPricePer1M: { type: Number, default: 0 },
              outputPricePer1M: { type: Number, default: 0 },
              enabled: { type: Boolean, default: true },
            },
          ],
        },
      ],
      taskRouting: {
        calendarExtraction: {
          providerId: { type: String, default: 'gemini' },
          modelId: { type: String, default: 'gemini-3.8-flash' },
        },
        fallbackModel: {
          providerId: { type: String, default: 'gemini' },
          modelId: { type: String, default: 'gemini-3.5-flash-lite' },
        },
      },
      usage: {
        totalRequests: { type: Number, default: 0 },
        totalInputTokens: { type: Number, default: 0 },
        totalOutputTokens: { type: Number, default: 0 },
        estimatedCostUsd: { type: Number, default: 0 },
        lastUsedAt: { type: Date, default: null },
        recentLogs: [
          {
            task: { type: String, default: 'calendar_extraction' },
            providerId: { type: String, default: '' },
            modelId: { type: String, default: '' },
            inputTokens: { type: Number, default: 0 },
            outputTokens: { type: Number, default: 0 },
            costUsd: { type: Number, default: 0 },
            status: { type: String, enum: ['success', 'error'], default: 'success' },
            error: { type: String, default: '' },
            createdAt: { type: Date, default: Date.now },
          },
        ],
      },
    },
  },
  { timestamps: true }
);

// Index on ownerId
AgencySchema.index({ ownerId: 1 });

module.exports = mongoose.model('Agency', AgencySchema);

const mongoose = require('mongoose');

const ContentImportBatchSchema = new mongoose.Schema(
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
    importedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
    },
    fileHash: {
      type: String,
      required: true,
    },
    brandName: {
      type: String,
      trim: true,
      default: '',
    },
    campaignName: {
      type: String,
      trim: true,
      default: '',
    },
    dateRange: {
      type: String,
      trim: true,
      default: '',
    },
    strategyGoals: {
      type: String,
      default: '',
    },
    contentMix: {
      type: mongoose.Schema.Types.Mixed,
      default: [],
    },
    weeklyThemes: [
      {
        week: { type: String, trim: true },
        theme: { type: String, trim: true },
        focus: { type: String, trim: true },
      },
    ],
    contentPillars: {
      type: [String],
      default: [],
    },
    keyDates: [
      {
        date: { type: String, trim: true },
        label: { type: String, trim: true },
      },
    ],
    postingFrequency: {
      type: String,
      trim: true,
      default: '',
    },
    totalPosts: {
      type: Number,
      default: 0,
    },
    warnings: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

ContentImportBatchSchema.index({ agencyId: 1, clientId: 1, createdAt: -1 });
ContentImportBatchSchema.index({ agencyId: 1, clientId: 1, fileHash: 1 });

module.exports = mongoose.model('ContentImportBatch', ContentImportBatchSchema);

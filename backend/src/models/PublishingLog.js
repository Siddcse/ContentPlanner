const mongoose = require('mongoose');

const PublishingLogSchema = new mongoose.Schema(
  {
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agency',
      required: true,
    },
    postId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
    },
    platform: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'publishing', 'published', 'failed'],
      required: true,
    },
    errorMessage: {
      type: String,
    },
    publishedUrl: {
      type: String,
    },
    externalPostId: {
      type: String,
    },
    publishedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

// Index on postId + agencyId
PublishingLogSchema.index({ postId: 1, agencyId: 1 });

module.exports = mongoose.model('PublishingLog', PublishingLogSchema);

const mongoose = require('mongoose');

const SocialAccountSchema = new mongoose.Schema(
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
    platform: {
      type: String,
      enum: ['instagram', 'facebook', 'linkedin', 'twitter', 'pinterest', 'youtube'],
      required: true,
    },
    accountName: {
      type: String,
      required: true,
    },
    username: {
      type: String,
    },
    profileImage: {
      type: String,
    },
    connectionStatus: {
      type: String,
      enum: ['manual', 'connected', 'disconnected', 'expired'],
      default: 'manual',
    },
    externalAccountId: {
      type: String,
    },
    accessToken: {
      type: String,
      select: false,
    },
    refreshToken: {
      type: String,
      select: false,
    },
  },
  { timestamps: true }
);

// Index on agencyId + clientId
SocialAccountSchema.index({ agencyId: 1, clientId: 1 });

// Compound unique index on clientId + platform + username
SocialAccountSchema.index({ clientId: 1, platform: 1, username: 1 }, { unique: true });

module.exports = mongoose.model('SocialAccount', SocialAccountSchema);

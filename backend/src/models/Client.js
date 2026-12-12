const mongoose = require('mongoose');

const ClientSchema = new mongoose.Schema(
  {
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agency',
      required: true,
    },
    name: {
      type: String,
      required: true,
    },
    companyName: {
      type: String,
    },
    email: {
      type: String,
      required: true,
    },
    phone: {
      type: String,
    },
    industry: {
      type: String,
    },
    tg: {
      type: String,
      trim: true,
      default: '',
    },
    designer: {
      type: String,
      trim: true,
      default: '',
    },
    videoEditor: {
      type: String,
      trim: true,
      default: '',
    },
    smmLead: {
      type: String,
      trim: true,
      default: '',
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
    logoData: {
      type: Buffer,
      select: false,
    },
    logoMimeType: {
      type: String,
      select: false,
    },
    brandColors: {
      type: [String],
    },
    assignedMembers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    socialPlatforms: {
      type: [String],
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'archived'],
      default: 'active',
    },
  },
  { timestamps: true }
);

// Index on agencyId
ClientSchema.index({ agencyId: 1 });

// Compound unique index on agencyId + email
ClientSchema.index({ agencyId: 1, email: 1 }, { unique: true });

module.exports = mongoose.model('Client', ClientSchema);

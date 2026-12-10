const mongoose = require('mongoose');

const ImportMappingProfileSchema = new mongoose.Schema(
  {
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agency',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    strategy: {
      type: String,
      enum: ['static_table', 'static_cards', 'script_ast', 'ai_fallback'],
      required: true,
    },
    structureSignature: {
      type: String,
      required: true,
      trim: true,
    },
    rawKeys: {
      type: [String],
      default: [],
    },
    fieldMappings: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    usageCount: {
      type: Number,
      default: 1,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

ImportMappingProfileSchema.index(
  { agencyId: 1, structureSignature: 1 },
  { unique: true }
);

module.exports = mongoose.model('ImportMappingProfile', ImportMappingProfileSchema);

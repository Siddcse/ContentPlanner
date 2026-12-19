const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { generateUniqueSlug } = require('../utils/publicId');

const UserSchema = new mongoose.Schema(
  {
    publicId: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['super_admin', 'agency_admin', 'manager', 'editor_designer', 'team_member', 'client'],
      required: true,
    },
    agencyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Agency',
      required: true,
    },
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Client',
    },
    avatar: {
      type: String,
      default: '',
    },
    avatarData: {
      type: Buffer,
      select: false,
    },
    avatarMimeType: {
      type: String,
      select: false,
    },
    phone: {
      type: String,
    },
    profession: {
      type: String,
      trim: true,
      default: '',
    },
    department: {
      type: String,
      trim: true,
      default: '',
    },
    location: {
      type: String,
      trim: true,
      default: '',
    },
    bio: {
      type: String,
      trim: true,
      default: '',
    },
    skills: {
      type: String,
      trim: true,
      default: '',
    },
    portfolioUrl: {
      type: String,
      trim: true,
      default: '',
    },
    currentWork: {
      type: String,
      trim: true,
      default: '',
    },
    currentWorkUpdatedAt: {
      type: Date,
    },
    activeWorkSessionStart: {
      type: Date,
      default: null,
    },
    totalWorkSeconds: {
      type: Number,
      default: 0,
    },
    lastWorkActivityAt: {
      type: Date,
      default: null,
    },
    workSessions: [
      {
        startedAt: { type: Date, required: true },
        endedAt: { type: Date, default: null },
        durationSeconds: { type: Number, default: 0 },
        status: {
          type: String,
          enum: ['active', 'paused', 'stopped'],
          default: 'active',
        },
        currentWork: { type: String, trim: true, default: '' },
      },
    ],
    assignedWork: {
      type: String,
      trim: true,
      default: '',
    },
    assignedWorkAt: {
      type: Date,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'invited'],
      default: 'active',
    },
    lastLogin: {
      type: Date,
    },
    passwordChangedAt: {
      type: Date,
      select: false,
    },
    resetPasswordToken: {
      type: String,
      select: false,
    },
    resetPasswordExpire: {
      type: Date,
      select: false,
    },
  },
  { timestamps: true }
);

// agencyId index. Email uniqueness is already declared via
// `unique: true` on the email field above — declaring
// `UserSchema.index({ email: 1 })` again creates a duplicate
// index definition, which Mongoose warns about and MongoDB ignores.
UserSchema.index({ agencyId: 1 });

// Pre-save hook to generate publicId and hash password
UserSchema.pre('save', async function () {
  if (!this.publicId) {
    this.publicId = await generateUniqueSlug(
      this.constructor,
      this.name,
      null,
      'user',
      this._id
    );
  }
  if (!this.isModified('password')) {
    return;
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Instance method to match password
UserSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', UserSchema);

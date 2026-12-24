const mongoose = require('mongoose');

const securityGuardSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    badgeId: { type: String, default: '', trim: true },
    idType: {
      type: String,
      enum: ['badge', 'fayda', 'passport', 'national_id'],
      default: 'badge',
    },
    idNumber: { type: String, default: '', trim: true },
    phoneNumber: { type: String, default: '', trim: true },
    shift: {
      type: String,
      enum: ['Morning', 'Afternoon', 'Night', 'Rotational'],
      default: 'Morning',
    },
    notes: { type: String, default: '', trim: true },
    photoDataUrl: { type: String, default: '' },
    pinHash: { type: String, required: true, select: false },
    failedAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    isActive: { type: Boolean, default: true, index: true },
    lastLoginAt: { type: Date, default: null },
    createdByName: { type: String, default: '' },
    updatedByName: { type: String, default: '' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SecurityGuard', securityGuardSchema);

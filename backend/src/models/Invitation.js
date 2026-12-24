const mongoose = require('mongoose');

const invitationSchema = new mongoose.Schema(
  {
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
      index: true,
    },
    createdById: {
      type: String,
      required: true,
      index: true,
    },
    createdByName: { type: String, default: '', trim: true },
    createdByRole: { type: String, default: '', trim: true },
    hostPhoneNumber: { type: String, default: '', trim: true },
    source: {
      type: String,
      enum: ['department', 'door_request'],
      default: 'department',
      index: true,
    },
    invitationType: {
      type: String,
      enum: ['single', 'group'],
      default: 'single',
    },
    groupName: { type: String, default: '', trim: true },
    purpose: { type: String, required: true, trim: true },
    scheduledDate: { type: Date, required: true, index: true },
    validUntil: { type: Date, default: null, index: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'sent_back', 'rejected'],
      default: 'pending',
      index: true,
    },
    gatekeeperFeedback: { type: String, default: '', trim: true },
    reviewedById: { type: String, default: null },
    reviewedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

invitationSchema.index({ createdAt: -1 });
invitationSchema.index({ departmentId: 1, status: 1, createdAt: -1 });

module.exports = mongoose.model('Invitation', invitationSchema);

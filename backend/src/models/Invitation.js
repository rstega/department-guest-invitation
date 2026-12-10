const mongoose = require('mongoose');

const invitationSchema = new mongoose.Schema(
  {
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    hostPhoneNumber: { type: String, required: true, trim: true },
    invitationType: {
      type: String,
      enum: ['single', 'group'],
      default: 'single',
    },
    groupName: { type: String, default: '', trim: true },
    purpose: { type: String, required: true, trim: true },
    scheduledDate: { type: Date, required: true },
    status: {
      type: String,
      enum: ['pending', 'approved', 'sent_back', 'rejected'],
      default: 'pending',
    },
    gatekeeperFeedback: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Invitation', invitationSchema);
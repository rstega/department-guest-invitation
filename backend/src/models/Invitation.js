const mongoose = require('mongoose');

const invitationSchema = new mongoose.Schema(
  {
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    hostPhoneNumber: { type: String, required: true, trim: true },
    visitType: { type: String, enum: ['single', 'group'], default: 'single' },
    groupOrOrganizationName: { type: String, trim: true },
    purpose: { type: String, required: true, minlength: 5, maxlength: 500 },
    scheduledDate: { type: Date, required: true, index: true },
    status: {
      type: String,
      default: 'pending',
      index: true,
    },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewNote: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Invitation', invitationSchema);

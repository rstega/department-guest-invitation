const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    invitation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Invitation',
      default: null,
      index: true,
    },
    performedById: {
      type: String,
      default: null,
    },
    performedByName: {
      type: String,
      default: 'System',
      trim: true,
    },
    performedByRole: {
      type: String,
      default: '',
      trim: true,
    },
    action: { type: String, required: true, index: true },
    details: { type: String, default: '' },
    metadata: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);

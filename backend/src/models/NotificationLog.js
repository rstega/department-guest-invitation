const mongoose = require('mongoose');

const notificationLogSchema = new mongoose.Schema(
  {
    event: { type: String, required: true, index: true },
    channel: { type: String, enum: ['telegram', 'webhook', 'sms'], required: true },
    recipient: { type: String, default: '' },
    status: { type: String, enum: ['sent', 'failed', 'skipped'], required: true, index: true },
    invitation: { type: mongoose.Schema.Types.ObjectId, ref: 'Invitation', default: null },
    messagePreview: { type: String, default: '' },
    errorMessage: { type: String, default: '' },
  },
  { timestamps: true }
);

notificationLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model('NotificationLog', notificationLogSchema);

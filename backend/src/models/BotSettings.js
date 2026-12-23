const mongoose = require('mongoose');

const botSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    telegramEnabled: { type: Boolean, default: false },
    telegramBotTokenEncrypted: { type: String, default: '' },
    telegramDefaultChatId: { type: String, default: '', trim: true },
    webhookEnabled: { type: Boolean, default: false },
    webhookUrl: { type: String, default: '', trim: true },
    webhookSecretEncrypted: { type: String, default: '' },
    notifyOnArrival: { type: Boolean, default: true },
    notifyOnDoorRequest: { type: Boolean, default: true },
    notifyOnInvitationCreated: { type: Boolean, default: false },
    notifyOnDecision: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BotSettings', botSettingsSchema);

const mongoose = require('mongoose');

const botSettingsSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    telegramEnabled: { type: Boolean, default: false },
    telegramBotTokenEncrypted: { type: String, default: '' },
    telegramBotUsername: { type: String, default: '', trim: true },
    telegramDefaultChatId: { type: String, default: '', trim: true },
    telegramPollingEnabled: { type: Boolean, default: true },
    webhookEnabled: { type: Boolean, default: false },
    webhookUrl: { type: String, default: '', trim: true },
    webhookSecretEncrypted: { type: String, default: '' },
    notifyOnArrival: { type: Boolean, default: true },
    notifyOnDoorRequest: { type: Boolean, default: true },
    notifyOnInvitationCreated: { type: Boolean, default: false },
    notifyOnDecision: { type: Boolean, default: true },
    smsEnabled: { type: Boolean, default: false },
    smsProvider: {
      type: String,
      enum: ['webhook', 'afromessage', 'twilio'],
      default: 'webhook',
    },
    smsApiUrl: { type: String, default: '', trim: true },
    smsApiKeyEncrypted: { type: String, default: '' },
    smsSenderId: { type: String, default: 'GBI-GATE', trim: true },
    notifyGuestSmsOnApproval: { type: Boolean, default: true },
    notifyGuestSmsOnCheckIn: { type: Boolean, default: true },
    notifyGuestTelegramOnCheckIn: { type: Boolean, default: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('BotSettings', botSettingsSchema);

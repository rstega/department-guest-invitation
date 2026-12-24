const BotSettings = require('../models/BotSettings');
const NotificationLog = require('../models/NotificationLog');
const { env, allowedOrigins } = require('../config/env');
const { decrypt, encrypt, maskSecret, signWebhookPayload } = require('../utils/crypto');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (!['https:', 'http:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (host === '169.254.169.254' || host === 'metadata.google.internal') return false;
    return true;
  } catch {
    return false;
  }
}

async function getEffectiveBotConfig() {
  const doc = await BotSettings.findOne({ key: 'default' }).lean();
  let telegramToken = env.TELEGRAM_BOT_TOKEN || '';
  if (doc?.telegramBotTokenEncrypted) {
    try {
      telegramToken = decrypt(doc.telegramBotTokenEncrypted) || '';
    } catch {
      telegramToken = '';
    }
  }

  let webhookSecret = env.BOT_WEBHOOK_SECRET || '';
  if (doc?.webhookSecretEncrypted) {
    try {
      webhookSecret = decrypt(doc.webhookSecretEncrypted) || '';
    } catch {
      webhookSecret = '';
    }
  }

  let smsApiKey = env.SMS_API_KEY || '';
  if (doc?.smsApiKeyEncrypted) {
    try {
      smsApiKey = decrypt(doc.smsApiKeyEncrypted) || '';
    } catch {
      smsApiKey = '';
    }
  }

  return {
    telegramEnabled: doc ? Boolean(doc.telegramEnabled) : Boolean(telegramToken),
    telegramBotToken: telegramToken,
    telegramBotUsername: doc?.telegramBotUsername || '',
    telegramDefaultChatId: doc?.telegramDefaultChatId || env.TELEGRAM_DEFAULT_CHAT_ID || '',
    telegramPollingEnabled: doc ? doc.telegramPollingEnabled !== false : true,
    webhookEnabled: doc ? Boolean(doc.webhookEnabled) : Boolean(env.BOT_WEBHOOK_URL),
    webhookUrl: doc?.webhookUrl || env.BOT_WEBHOOK_URL || '',
    webhookSecret,
    notifyOnArrival: doc ? Boolean(doc.notifyOnArrival) : true,
    notifyOnDoorRequest: doc ? Boolean(doc.notifyOnDoorRequest) : true,
    notifyOnInvitationCreated: doc ? Boolean(doc.notifyOnInvitationCreated) : false,
    notifyOnDecision: doc ? Boolean(doc.notifyOnDecision) : true,
    smsEnabled: doc ? Boolean(doc.smsEnabled) : Boolean(env.SMS_API_URL),
    smsProvider: doc?.smsProvider || 'webhook',
    smsApiUrl: doc?.smsApiUrl || env.SMS_API_URL || '',
    smsApiKey,
    smsSenderId: doc?.smsSenderId || env.SMS_SENDER_ID || 'GBI-GATE',
    notifyGuestSmsOnApproval: doc ? Boolean(doc.notifyGuestSmsOnApproval) : true,
    notifyGuestSmsOnCheckIn: doc ? Boolean(doc.notifyGuestSmsOnCheckIn) : true,
    notifyGuestTelegramOnCheckIn: doc ? Boolean(doc.notifyGuestTelegramOnCheckIn) : true,
  };
}

async function getSanitizedBotConfig() {
  const cfg = await getEffectiveBotConfig();
  return {
    telegramEnabled: cfg.telegramEnabled,
    hasTelegramBotToken: Boolean(cfg.telegramBotToken),
    telegramBotTokenMasked: maskSecret(cfg.telegramBotToken),
    telegramBotUsername: cfg.telegramBotUsername,
    telegramDefaultChatId: cfg.telegramDefaultChatId,
    telegramPollingEnabled: cfg.telegramPollingEnabled,
    webhookEnabled: cfg.webhookEnabled,
    webhookUrl: cfg.webhookUrl,
    hasWebhookSecret: Boolean(cfg.webhookSecret),
    notifyOnArrival: cfg.notifyOnArrival,
    notifyOnDoorRequest: cfg.notifyOnDoorRequest,
    notifyOnInvitationCreated: cfg.notifyOnInvitationCreated,
    notifyOnDecision: cfg.notifyOnDecision,
    smsEnabled: cfg.smsEnabled,
    smsProvider: cfg.smsProvider,
    smsApiUrl: cfg.smsApiUrl,
    hasSmsApiKey: Boolean(cfg.smsApiKey),
    smsApiKeyMasked: maskSecret(cfg.smsApiKey),
    smsSenderId: cfg.smsSenderId,
    notifyGuestSmsOnApproval: cfg.notifyGuestSmsOnApproval,
    notifyGuestSmsOnCheckIn: cfg.notifyGuestSmsOnCheckIn,
    notifyGuestTelegramOnCheckIn: cfg.notifyGuestTelegramOnCheckIn,
  };
}

async function updateBotConfig(updates) {
  const existing = (await BotSettings.findOne({ key: 'default' })) || new BotSettings({ key: 'default' });

  if (typeof updates.telegramEnabled === 'boolean') existing.telegramEnabled = updates.telegramEnabled;
  if (typeof updates.telegramBotToken === 'string' && updates.telegramBotToken.trim()) {
    existing.telegramBotTokenEncrypted = encrypt(updates.telegramBotToken.trim());
    existing.telegramBotUsername = '';
  }
  if (updates.clearTelegramBotToken) {
    existing.telegramBotTokenEncrypted = '';
    existing.telegramBotUsername = '';
  }
  if (typeof updates.telegramDefaultChatId === 'string') {
    existing.telegramDefaultChatId = updates.telegramDefaultChatId.trim();
  }
  if (typeof updates.telegramPollingEnabled === 'boolean') {
    existing.telegramPollingEnabled = updates.telegramPollingEnabled;
  }

  if (typeof updates.webhookEnabled === 'boolean') existing.webhookEnabled = updates.webhookEnabled;
  if (typeof updates.webhookUrl === 'string') {
    const url = updates.webhookUrl.trim();
    if (url && !isSafeHttpUrl(url)) throw new Error('Invalid or disallowed webhook URL');
    existing.webhookUrl = url;
  }
  if (typeof updates.webhookSecret === 'string' && updates.webhookSecret.trim()) {
    existing.webhookSecretEncrypted = encrypt(updates.webhookSecret.trim());
  }
  if (updates.clearWebhookSecret) existing.webhookSecretEncrypted = '';

  if (typeof updates.notifyOnArrival === 'boolean') existing.notifyOnArrival = updates.notifyOnArrival;
  if (typeof updates.notifyOnDoorRequest === 'boolean') existing.notifyOnDoorRequest = updates.notifyOnDoorRequest;
  if (typeof updates.notifyOnInvitationCreated === 'boolean') {
    existing.notifyOnInvitationCreated = updates.notifyOnInvitationCreated;
  }
  if (typeof updates.notifyOnDecision === 'boolean') existing.notifyOnDecision = updates.notifyOnDecision;

  if (typeof updates.smsEnabled === 'boolean') existing.smsEnabled = updates.smsEnabled;
  if (updates.smsProvider && ['webhook', 'afromessage', 'twilio'].includes(updates.smsProvider)) {
    existing.smsProvider = updates.smsProvider;
  }
  if (typeof updates.smsApiUrl === 'string') {
    const url = updates.smsApiUrl.trim();
    if (url && !isSafeHttpUrl(url)) throw new Error('Invalid or disallowed SMS API URL');
    existing.smsApiUrl = url;
  }
  if (typeof updates.smsApiKey === 'string' && updates.smsApiKey.trim()) {
    existing.smsApiKeyEncrypted = encrypt(updates.smsApiKey.trim());
  }
  if (updates.clearSmsApiKey) existing.smsApiKeyEncrypted = '';
  if (typeof updates.smsSenderId === 'string') existing.smsSenderId = updates.smsSenderId.trim();
  if (typeof updates.notifyGuestSmsOnApproval === 'boolean') {
    existing.notifyGuestSmsOnApproval = updates.notifyGuestSmsOnApproval;
  }
  if (typeof updates.notifyGuestSmsOnCheckIn === 'boolean') {
    existing.notifyGuestSmsOnCheckIn = updates.notifyGuestSmsOnCheckIn;
  }
  if (typeof updates.notifyGuestTelegramOnCheckIn === 'boolean') {
    existing.notifyGuestTelegramOnCheckIn = updates.notifyGuestTelegramOnCheckIn;
  }

  await existing.save();
  return getSanitizedBotConfig();
}

function buildTelegramMessage({ event, invitation, guests = [], department, actor, note }) {
  const deptName = department?.name
    ? `${department.name}${department.code ? ` (${department.code})` : ''}`
    : 'Assigned Department';
  const loc = [department?.building, department?.floor].filter(Boolean).join(', ');
  const titles = {
    guest_arrived: 'GUEST ARRIVED AT GATE',
    door_entry_requested: 'DOOR ENTRY REQUEST — ACTION NEEDED',
    invitation_created: 'NEW INVITATION SUBMITTED',
    invitation_decided: `INVITATION ${String(invitation?.status || '').toUpperCase()}`,
    test: 'BOT CONNECTION TEST',
  };

  const guestLines = (guests || []).slice(0, 5).map((g) => {
    const idTag = g.idNumber ? ` | ID: ${escapeHtml(g.idNumber)}` : '';
    const passTag = g.passToken ? ` | Stay ID: <code>${escapeHtml(g.passToken)}</code>` : '';
    const srcTag = g.idType && g.idType !== 'manual' ? ` [${escapeHtml(g.idType.toUpperCase())}]` : '';
    return `• <b>${escapeHtml(g.fullName)}</b>${srcTag}${idTag}${passTag}`;
  });
  if ((guests || []).length > 5) {
    guestLines.push(`• ...and ${guests.length - 5} more`);
  }

  const lines = [
    `<b>${titles[event] || escapeHtml(event)}</b>`,
    `<b>Department:</b> ${escapeHtml(deptName)}${loc ? ` (${escapeHtml(loc)})` : ''}`,
  ];
  if (invitation?.purpose) lines.push(`<b>Purpose:</b> ${escapeHtml(invitation.purpose)}`);
  if (guestLines.length > 0) lines.push(`<b>Visitor(s):</b>\n${guestLines.join('\n')}`);
  if (invitation?.validUntil) {
    lines.push(`<b>Valid Until:</b> ${escapeHtml(new Date(invitation.validUntil).toLocaleString())}`);
  }
  if (invitation?.status) lines.push(`<b>Status:</b> ${escapeHtml(invitation.status.toUpperCase())}`);
  if (actor?.name) lines.push(`<b>Reported by:</b> ${escapeHtml(actor.name)}`);
  if (note) lines.push(`<b>Note:</b> ${escapeHtml(note)}`);
  return lines.join('\n');
}

async function sendTelegramMessage({ token, chatId, text, photoDataUrl, replyMarkup = null }) {
  if (photoDataUrl && /^data:image\/(webp|png|jpeg);base64,/.test(photoDataUrl)) {
    try {
      const [meta, b64] = photoDataUrl.split(',');
      const mime = meta.match(/data:([^;]+);/)?.[1] || 'image/webp';
      const ext = mime.split('/')[1] || 'webp';
      const buf = Buffer.from(b64, 'base64');
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('caption', text.slice(0, 1020));
      form.append('parse_mode', 'HTML');
      if (replyMarkup) form.append('reply_markup', JSON.stringify(replyMarkup));
      form.append('photo', new Blob([buf], { type: mime }), `visitor.${ext}`);

      const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return;
    } catch {
      // Fall back to sendMessage
    }
  }

  const payload = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
  };
  if (replyMarkup) payload.reply_markup = replyMarkup;

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Telegram API ${res.status}: ${body.slice(0, 200)}`);
  }
}

async function sendSmsMessage({ provider, apiUrl, apiKey, senderId, to, message, passToken, validUntil }) {
  const endpoint =
    apiUrl ||
    (provider === 'afromessage' ? 'https://api.afromessage.com/api/send' : '');
  if (!endpoint || !isSafeHttpUrl(endpoint)) {
    throw new Error('SMS API URL is not configured or invalid');
  }

  if (provider === 'twilio') {
    const form = new URLSearchParams({ To: to, From: senderId, Body: message });
    const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
    if (apiKey) {
      headers.Authorization = `Basic ${Buffer.from(apiKey).toString('base64')}`;
    }
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: form.toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`Twilio SMS ${res.status}`);
    return;
  }

  if (provider === 'afromessage') {
    const headers = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ from: senderId, to, message }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`AfroMessage SMS ${res.status}`);
    return;
  }

  const headers = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ to, from: senderId, message, passToken, validUntil }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`SMS webhook ${res.status}`);
}

async function buildGuestStayMessage({ guest, invitation, department }) {
  const cfg = await getEffectiveBotConfig();
  const origin = allowedOrigins[0] || 'http://localhost:5173';
  const verifyUrl = `${origin}/?pass=${encodeURIComponent(guest.passToken || '')}`;
  const telegramDeepLink =
    cfg.telegramBotUsername && guest.passToken
      ? `https://t.me/${cfg.telegramBotUsername}?start=${encodeURIComponent(guest.passToken)}`
      : '';
  const deptLabel = department?.name
    ? `${department.name}${department.code ? ` (${department.code})` : ''}`
    : 'Assigned Department';
  const approvedAt = invitation?.reviewedAt || invitation?.scheduledDate || new Date();
  const validUntil = invitation?.validUntil
    ? new Date(invitation.validUntil).toLocaleString()
    : 'End of visit day';
  const smsText = `GBI Stay Pass: ${guest.passToken} | Dept: ${deptLabel} | Approved: ${new Date(
    approvedAt
  ).toLocaleString()} | Valid Until: ${validUntil}${telegramDeepLink ? ` | Telegram: ${telegramDeepLink}` : ` | Verify: ${verifyUrl}`}`;
  return { smsText, verifyUrl, telegramDeepLink, deptLabel, approvedAt, validUntil };
}

/**
 * Send Stay ID + validity window directly to the guest via Telegram (and SMS if enabled).
 */
async function dispatchGuestStayPass({ event, guest, invitation, department, forceSms = false, testPhone = '' }) {
  const { smsText, verifyUrl, telegramDeepLink } = await buildGuestStayMessage({ guest, invitation, department });
  const cfg = await getEffectiveBotConfig();
  const targetPhone = testPhone || guest.phoneNumber || '';
  const delivery = {
    sms: 'skipped',
    telegram: 'skipped',
    smsText,
    verifyUrl,
    telegramDeepLink,
    botUsername: cfg.telegramBotUsername || '',
  };

  const shouldSms =
    forceSms ||
    (cfg.smsEnabled &&
      Boolean(targetPhone) &&
      ((event === 'approved' && cfg.notifyGuestSmsOnApproval) ||
        (event === 'checked_in' && cfg.notifyGuestSmsOnCheckIn)));

  if (shouldSms && cfg.smsEnabled && targetPhone) {
    try {
      await sendSmsMessage({
        provider: cfg.smsProvider,
        apiUrl: cfg.smsApiUrl,
        apiKey: cfg.smsApiKey,
        senderId: cfg.smsSenderId,
        to: targetPhone,
        message: smsText,
        passToken: guest.passToken,
        validUntil: invitation?.validUntil || null,
      });
      await NotificationLog.create({
        event: `guest_stay_${event}`,
        channel: 'sms',
        recipient: targetPhone,
        status: 'sent',
        invitation: invitation?._id || null,
        messagePreview: smsText.slice(0, 240),
      });
      delivery.sms = 'sent';
    } catch (err) {
      await NotificationLog.create({
        event: `guest_stay_${event}`,
        channel: 'sms',
        recipient: targetPhone,
        status: 'failed',
        invitation: invitation?._id || null,
        messagePreview: smsText.slice(0, 240),
        errorMessage: err.message,
      });
      delivery.sms = 'failed';
    }
  }

  // Optional direct Telegram message to visitor when guest.telegramChatId is supplied
  if (
    cfg.telegramEnabled &&
    cfg.telegramBotToken &&
    guest.telegramChatId &&
    cfg.notifyGuestTelegramOnCheckIn
  ) {
    const tgText = [
      `<b>GBI Visitor Stay Pass</b>`,
      `<b>Pass ID:</b> <code>${escapeHtml(guest.passToken)}</code>`,
      `<b>Guest:</b> ${escapeHtml(guest.fullName)}`,
      `<b>Department:</b> ${escapeHtml(department?.name || 'Assigned Department')}`,
      `<b>Approved:</b> ${escapeHtml(new Date(invitation?.reviewedAt || Date.now()).toLocaleString())}`,
      `<b>Valid Until:</b> ${escapeHtml(
        invitation?.validUntil ? new Date(invitation.validUntil).toLocaleString() : 'End of visit day'
      )}`,
      `<b>Check Status:</b> ${escapeHtml(verifyUrl)}`,
    ].join('\n');

    try {
      await sendTelegramMessage({
        token: cfg.telegramBotToken,
        chatId: guest.telegramChatId,
        text: tgText,
      });
      await NotificationLog.create({
        event: `guest_stay_${event}`,
        channel: 'telegram',
        recipient: guest.telegramChatId,
        status: 'sent',
        invitation: invitation?._id || null,
        messagePreview: smsText.slice(0, 240),
      });
      delivery.telegram = 'sent';
    } catch (err) {
      await NotificationLog.create({
        event: `guest_stay_${event}`,
        channel: 'telegram',
        recipient: guest.telegramChatId,
        status: 'failed',
        invitation: invitation?._id || null,
        messagePreview: smsText.slice(0, 240),
        errorMessage: err.message,
      });
      delivery.telegram = 'failed';
    }
  }

  return delivery;
}

async function dispatchBotNotification({
  event,
  invitation = null,
  guests = [],
  department = null,
  actor = null,
  note = '',
  force = false,
}) {
  try {
    const cfg = await getEffectiveBotConfig();
    const shouldSend =
      force ||
      (event === 'guest_arrived' && cfg.notifyOnArrival) ||
      (event === 'door_entry_requested' && cfg.notifyOnDoorRequest) ||
      (event === 'invitation_created' && cfg.notifyOnInvitationCreated) ||
      (event === 'invitation_decided' && cfg.notifyOnDecision);

    if (!shouldSend) return { sent: false, skipped: true };

    const messageText = buildTelegramMessage({ event, invitation, guests, department, actor, note });
    const preview = messageText.replace(/<[^>]+>/g, '').slice(0, 240);
    const results = [];

    const chatIds = Array.from(
      new Set([department?.botChatId, cfg.telegramDefaultChatId].map((s) => (s || '').trim()).filter(Boolean))
    );

    if (cfg.telegramEnabled && cfg.telegramBotToken && chatIds.length > 0) {
      const firstPhoto = guests.find((g) => g.photoDataUrl)?.photoDataUrl || null;
      const replyMarkup =
        event === 'door_entry_requested' && invitation?._id
          ? {
              inline_keyboard: [
                [
                  { text: '🟢 Approve & Issue Pass', callback_data: `door_approve:${invitation._id}` },
                  { text: '🔴 Deny Entry', callback_data: `door_reject:${invitation._id}` },
                ],
              ],
            }
          : null;

      for (const chatId of chatIds) {
        try {
          await sendTelegramMessage({
            token: cfg.telegramBotToken,
            chatId,
            text: messageText,
            photoDataUrl: firstPhoto,
            replyMarkup,
          });
          await NotificationLog.create({
            event,
            channel: 'telegram',
            recipient: chatId,
            status: 'sent',
            invitation: invitation?._id || null,
            messagePreview: preview,
          });
          results.push({ channel: 'telegram', recipient: chatId, status: 'sent' });
        } catch (err) {
          await NotificationLog.create({
            event,
            channel: 'telegram',
            recipient: chatId,
            status: 'failed',
            invitation: invitation?._id || null,
            messagePreview: preview,
            errorMessage: err.message,
          });
          results.push({ channel: 'telegram', recipient: chatId, status: 'failed', error: err.message });
        }
      }
    }

    if (cfg.webhookEnabled && cfg.webhookUrl && isSafeHttpUrl(cfg.webhookUrl)) {
      const timestamp = new Date().toISOString();
      const bodyStr = JSON.stringify({
        event,
        timestamp,
        department: department
          ? { id: String(department._id || ''), name: department.name, code: department.code, building: department.building, floor: department.floor }
          : null,
        invitation: invitation
          ? { id: String(invitation._id || ''), purpose: invitation.purpose, status: invitation.status, source: invitation.source, scheduledDate: invitation.scheduledDate, validUntil: invitation.validUntil }
          : null,
        guests: (guests || []).map((g) => ({
          fullName: g.fullName,
          idType: g.idType || 'manual',
          idNumber: g.idNumber || '',
          passToken: g.passToken || '',
          checkedIn: Boolean(g.checkedIn),
        })),
        actor: actor ? { name: actor.name, role: actor.role } : null,
        note,
      });

      const headers = {
        'Content-Type': 'application/json',
        'X-Gbi-Event': event,
        'X-Gbi-Timestamp': timestamp,
      };
      if (cfg.webhookSecret) {
        headers['X-Gbi-Signature'] = `sha256=${signWebhookPayload(cfg.webhookSecret, bodyStr)}`;
      }

      try {
        const res = await fetch(cfg.webhookUrl, {
          method: 'POST',
          headers,
          body: bodyStr,
          signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
        await NotificationLog.create({
          event,
          channel: 'webhook',
          recipient: cfg.webhookUrl,
          status: 'sent',
          invitation: invitation?._id || null,
          messagePreview: preview,
        });
        results.push({ channel: 'webhook', recipient: cfg.webhookUrl, status: 'sent' });
      } catch (err) {
        await NotificationLog.create({
          event,
          channel: 'webhook',
          recipient: cfg.webhookUrl,
          status: 'failed',
          invitation: invitation?._id || null,
          messagePreview: preview,
          errorMessage: err.message,
        });
        results.push({ channel: 'webhook', recipient: cfg.webhookUrl, status: 'failed', error: err.message });
      }
    }

    return { sent: results.some((r) => r.status === 'sent'), results };
  } catch (err) {
    console.error('[BotService] Unexpected error:', err.message);
    return { sent: false, error: err.message };
  }
}

module.exports = {
  getEffectiveBotConfig,
  getSanitizedBotConfig,
  updateBotConfig,
  buildGuestStayMessage,
  dispatchGuestStayPass,
  dispatchBotNotification,
};

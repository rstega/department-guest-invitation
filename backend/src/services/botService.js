const BotSettings = require('../models/BotSettings');
const NotificationLog = require('../models/NotificationLog');
const { env } = require('../config/env');
const { decrypt, encrypt, maskSecret, signWebhookPayload } = require('../utils/crypto');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isSafeWebhookUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (!['https:', 'http:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata endpoints & obvious SSRF targets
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

  return {
    telegramEnabled: doc ? Boolean(doc.telegramEnabled) : Boolean(telegramToken),
    telegramBotToken: telegramToken,
    telegramDefaultChatId: doc?.telegramDefaultChatId || env.TELEGRAM_DEFAULT_CHAT_ID || '',
    webhookEnabled: doc ? Boolean(doc.webhookEnabled) : Boolean(env.BOT_WEBHOOK_URL),
    webhookUrl: doc?.webhookUrl || env.BOT_WEBHOOK_URL || '',
    webhookSecret,
    notifyOnArrival: doc ? Boolean(doc.notifyOnArrival) : true,
    notifyOnDoorRequest: doc ? Boolean(doc.notifyOnDoorRequest) : true,
    notifyOnInvitationCreated: doc ? Boolean(doc.notifyOnInvitationCreated) : false,
    notifyOnDecision: doc ? Boolean(doc.notifyOnDecision) : true,
  };
}

async function getSanitizedBotConfig() {
  const cfg = await getEffectiveBotConfig();
  return {
    telegramEnabled: cfg.telegramEnabled,
    hasTelegramBotToken: Boolean(cfg.telegramBotToken),
    telegramBotTokenMasked: maskSecret(cfg.telegramBotToken),
    telegramDefaultChatId: cfg.telegramDefaultChatId,
    webhookEnabled: cfg.webhookEnabled,
    webhookUrl: cfg.webhookUrl,
    hasWebhookSecret: Boolean(cfg.webhookSecret),
    notifyOnArrival: cfg.notifyOnArrival,
    notifyOnDoorRequest: cfg.notifyOnDoorRequest,
    notifyOnInvitationCreated: cfg.notifyOnInvitationCreated,
    notifyOnDecision: cfg.notifyOnDecision,
  };
}

async function updateBotConfig(updates) {
  const existing = (await BotSettings.findOne({ key: 'default' })) || new BotSettings({ key: 'default' });

  if (typeof updates.telegramEnabled === 'boolean') existing.telegramEnabled = updates.telegramEnabled;
  if (typeof updates.telegramBotToken === 'string' && updates.telegramBotToken.trim()) {
    existing.telegramBotTokenEncrypted = encrypt(updates.telegramBotToken.trim());
  }
  if (updates.clearTelegramBotToken) {
    existing.telegramBotTokenEncrypted = '';
  }
  if (typeof updates.telegramDefaultChatId === 'string') {
    existing.telegramDefaultChatId = updates.telegramDefaultChatId.trim();
  }
  if (typeof updates.webhookEnabled === 'boolean') existing.webhookEnabled = updates.webhookEnabled;
  if (typeof updates.webhookUrl === 'string') {
    const url = updates.webhookUrl.trim();
    if (url && !isSafeWebhookUrl(url)) {
      throw new Error('Invalid or disallowed webhook URL');
    }
    existing.webhookUrl = url;
  }
  if (typeof updates.webhookSecret === 'string' && updates.webhookSecret.trim()) {
    existing.webhookSecretEncrypted = encrypt(updates.webhookSecret.trim());
  }
  if (updates.clearWebhookSecret) {
    existing.webhookSecretEncrypted = '';
  }
  if (typeof updates.notifyOnArrival === 'boolean') existing.notifyOnArrival = updates.notifyOnArrival;
  if (typeof updates.notifyOnDoorRequest === 'boolean') existing.notifyOnDoorRequest = updates.notifyOnDoorRequest;
  if (typeof updates.notifyOnInvitationCreated === 'boolean') {
    existing.notifyOnInvitationCreated = updates.notifyOnInvitationCreated;
  }
  if (typeof updates.notifyOnDecision === 'boolean') existing.notifyOnDecision = updates.notifyOnDecision;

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
    const srcTag = g.idType && g.idType !== 'manual' ? ` [${escapeHtml(g.idType.toUpperCase())}]` : '';
    return `• <b>${escapeHtml(g.fullName)}</b>${srcTag}${idTag}`;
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
  if (invitation?.status) lines.push(`<b>Status:</b> ${escapeHtml(invitation.status.toUpperCase())}`);
  if (actor?.name) lines.push(`<b>Reported by:</b> ${escapeHtml(actor.name)}`);
  if (note) lines.push(`<b>Note:</b> ${escapeHtml(note)}`);
  return lines.join('\n');
}

async function sendTelegramMessage({ token, chatId, text, photoDataUrl }) {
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
      form.append('photo', new Blob([buf], { type: mime }), `visitor.${ext}`);

      const res = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
        method: 'POST',
        body: form,
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) return;
    } catch {
      // Fall back to sendMessage below
    }
  }

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Telegram API ${res.status}: ${body.slice(0, 200)}`);
  }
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

    // 1. Telegram channel(s): department-specific chat + default chat (deduped)
    const chatIds = Array.from(
      new Set([department?.botChatId, cfg.telegramDefaultChatId].map((s) => (s || '').trim()).filter(Boolean))
    );

    if (cfg.telegramEnabled && cfg.telegramBotToken && chatIds.length > 0) {
      const firstPhoto = guests.find((g) => g.photoDataUrl)?.photoDataUrl || null;
      for (const chatId of chatIds) {
        try {
          await sendTelegramMessage({
            token: cfg.telegramBotToken,
            chatId,
            text: messageText,
            photoDataUrl: firstPhoto,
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

    // 2. Generic Webhook
    if (cfg.webhookEnabled && cfg.webhookUrl && isSafeWebhookUrl(cfg.webhookUrl)) {
      const timestamp = new Date().toISOString();
      const bodyStr = JSON.stringify({
        event,
        timestamp,
        department: department
          ? { id: String(department._id || ''), name: department.name, code: department.code, building: department.building, floor: department.floor }
          : null,
        invitation: invitation
          ? { id: String(invitation._id || ''), purpose: invitation.purpose, status: invitation.status, source: invitation.source, scheduledDate: invitation.scheduledDate }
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
  dispatchBotNotification,
};

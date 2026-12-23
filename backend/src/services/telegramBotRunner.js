const crypto = require('crypto');
const BotSettings = require('../models/BotSettings');
const GuestMember = require('../models/GuestMember');
const Invitation = require('../models/Invitation');
const { env, allowedOrigins } = require('../config/env');
const { computeClearanceVerdict, computeDefaultValidUntil } = require('../utils/verdict');
const { findBestMatchingGuest } = require('../utils/guestSearch');
const { recordAudit } = require('./auditService');
const { getEffectiveBotConfig, dispatchGuestStayPass } = require('./botService');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function trafficEmoji(color) {
  if (color === 'green') return '🟢';
  if (color === 'yellow') return '🟡';
  return '🔴';
}

function formatTelegramStayCard({ guest, invitation, verdict, botUsername }) {
  const icon = trafficEmoji(verdict.trafficColor);
  const dept = invitation?.departmentId;
  const deptLine = dept?.name
    ? `${dept.name}${dept.code ? ` (${dept.code})` : ''}${[dept.building, dept.floor].filter(Boolean).length ? ` • ${[dept.building, dept.floor].filter(Boolean).join(', ')}` : ''}`
    : 'Assigned Department';

  if (!guest || !invitation) {
    return `${icon} <b>INVALID STAY PASS — NOT FOUND</b>\nNo active pass matched that Stay ID or phone number.`;
  }

  const origin = allowedOrigins[0] || 'http://localhost:5173';
  const webLink = guest.passToken ? `${origin}/?pass=${encodeURIComponent(guest.passToken)}` : '';
  const botLink =
    botUsername && guest.passToken
      ? `https://t.me/${botUsername}?start=${encodeURIComponent(guest.passToken)}`
      : '';

  const lines = [
    `${icon} <b>${escapeHtml(verdict.headline)}</b>`,
    `<b>Status:</b> ${escapeHtml(verdict.stayStatus)}`,
    `<b>Visitor:</b> ${escapeHtml(guest.fullName)}`,
    `<b>Stay ID:</b> <code>${escapeHtml(guest.passToken || 'PENDING')}</code>`,
    `<b>Department:</b> ${escapeHtml(deptLine)}`,
    `<b>Purpose:</b> ${escapeHtml(invitation.purpose)}`,
    `<b>Approved Date:</b> ${escapeHtml(
      invitation.reviewedAt
        ? new Date(invitation.reviewedAt).toLocaleString()
        : invitation.status === 'approved'
          ? new Date(invitation.scheduledDate).toLocaleString()
          : 'Pending Approval'
    )}`,
    `<b>Valid Until:</b> ${escapeHtml(
      invitation.validUntil ? new Date(invitation.validUntil).toLocaleString() : '—'
    )}`,
    `<b>Gate Check-In:</b> ${
      guest.checkedIn
        ? `Checked In (${new Date(guest.checkedInAt).toLocaleTimeString()})`
        : 'Not Yet Checked In'
    }`,
  ];

  if (webLink) lines.push(`<b>Pass Card:</b> ${escapeHtml(webLink)}`);
  if (botLink) lines.push(`<b>Bot Link:</b> ${escapeHtml(botLink)}`);
  return lines.join('\n');
}

async function tgApi(token, method, payload, fetchImpl = fetch) {
  const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || (json && json.ok === false)) {
    throw new Error(json?.description || `Telegram ${method} HTTP ${res.status}`);
  }
  return json?.result;
}

async function syncTelegramBotIdentity(token, fetchImpl = fetch) {
  if (!token) return '';
  try {
    const me = await tgApi(token, 'getMe', {}, fetchImpl);
    const username = me?.username || '';
    if (username) {
      await BotSettings.findOneAndUpdate(
        { key: 'default' },
        { $set: { telegramBotUsername: username } },
        { upsert: true }
      );
    }
    return username;
  } catch {
    return '';
  }
}

async function lookupPassByTokenOrPhone({ passToken, phoneDigits, query }) {
  return findBestMatchingGuest({
    passToken,
    phoneNumber: phoneDigits,
    query,
  });
}

async function handleTelegramUpdate(update, { token, cfg, fetchImpl = fetch }) {
  if (!update || !token) return { handled: false };

  // 1. Handle inline Approve / Deny callbacks from authorized Department / Security chats
  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = String(cq.message?.chat?.id || '');
    const data = String(cq.data || '');
    const [prefix, invId] = data.split(':');

    if ((prefix !== 'door_approve' && prefix !== 'door_reject') || !invId) {
      await tgApi(token, 'answerCallbackQuery', { callback_query_id: cq.id }, fetchImpl).catch(() => {});
      return { handled: false };
    }

    const invitation = await Invitation.findById(invId).populate(
      'departmentId',
      'name code building floor botChatId'
    );
    if (!invitation) {
      await tgApi(
        token,
        'answerCallbackQuery',
        { callback_query_id: cq.id, text: 'Invitation not found.' },
        fetchImpl
      ).catch(() => {});
      return { handled: true };
    }

    const allowedChats = [invitation.departmentId?.botChatId, cfg?.telegramDefaultChatId]
      .map((s) => String(s || '').trim())
      .filter(Boolean);

    if (!allowedChats.includes(chatId)) {
      await tgApi(
        token,
        'answerCallbackQuery',
        { callback_query_id: cq.id, text: 'Unauthorized chat for gate decisions.', show_alert: true },
        fetchImpl
      ).catch(() => {});
      return { handled: true, unauthorized: true };
    }

    const actorName =
      [cq.from?.first_name, cq.from?.last_name].filter(Boolean).join(' ') ||
      cq.from?.username ||
      'Telegram Staff';

    if (prefix === 'door_approve') {
      invitation.status = 'approved';
      invitation.gatekeeperFeedback = `Approved via Telegram by ${actorName}`;
      invitation.validUntil =
        invitation.validUntil || computeDefaultValidUntil(invitation.scheduledDate, 12);
      invitation.reviewedByName = `${actorName} (Telegram)`;
      invitation.reviewedAt = new Date();
      await invitation.save();

      const guests = await GuestMember.find({ invitation: invitation._id });
      for (const g of guests) {
        if (!g.passToken) {
          g.passToken = `PASS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          await g.save();
        }
        await dispatchGuestStayPass({
          event: 'approved',
          guest: g,
          invitation,
          department: invitation.departmentId,
        });
      }

      await recordAudit({
        invitationId: invitation._id,
        user: { id: `tg:${cq.from?.id || chatId}`, fullName: `${actorName} (Telegram)`, role: 'telegram_bot' },
        action: 'approve',
        details: `Approved via Telegram bot by ${actorName}`,
      });

      const passCodes = guests.map((g) => g.passToken).filter(Boolean).join(', ');
      await tgApi(
        token,
        'answerCallbackQuery',
        { callback_query_id: cq.id, text: `Approved! Stay ID: ${passCodes}` },
        fetchImpl
      ).catch(() => {});

      await tgApi(
        token,
        'sendMessage',
        {
          chat_id: chatId,
          text: `🟢 <b>APPROVED</b> by ${escapeHtml(actorName)}\n<b>Department:</b> ${escapeHtml(
            invitation.departmentId?.name || ''
          )}\n<b>Stay ID:</b> <code>${escapeHtml(passCodes)}</code>\n<b>Valid Until:</b> ${escapeHtml(
            new Date(invitation.validUntil).toLocaleString()
          )}`,
          parse_mode: 'HTML',
        },
        fetchImpl
      ).catch(() => {});
      return { handled: true, action: 'approve' };
    }

    invitation.status = 'rejected';
    invitation.gatekeeperFeedback = `Denied via Telegram by ${actorName}`;
    invitation.reviewedByName = `${actorName} (Telegram)`;
    invitation.reviewedAt = new Date();
    await invitation.save();

    await recordAudit({
      invitationId: invitation._id,
      user: { id: `tg:${cq.from?.id || chatId}`, fullName: `${actorName} (Telegram)`, role: 'telegram_bot' },
      action: 'reject',
      details: `Denied via Telegram bot by ${actorName}`,
    });

    await tgApi(
      token,
      'answerCallbackQuery',
      { callback_query_id: cq.id, text: 'Entry request denied.' },
      fetchImpl
    ).catch(() => {});

    await tgApi(
      token,
      'sendMessage',
      {
        chat_id: chatId,
        text: `🔴 <b>ENTRY DENIED</b> by ${escapeHtml(actorName)} for ${escapeHtml(
          invitation.purpose
        )}`,
        parse_mode: 'HTML',
      },
      fetchImpl
    ).catch(() => {});
    return { handled: true, action: 'reject' };
  }

  // 2. Handle direct messages (/start, /check, PASS-XXXXXX, or shared phone contact)
  const msg = update.message;
  if (!msg?.chat?.id) return { handled: false };
  const chatId = String(msg.chat.id);
  const botUsername = cfg?.telegramBotUsername || '';

  if (msg.contact?.phone_number) {
    const digits = String(msg.contact.phone_number).replace(/\D/g, '');
    const { guest, invitation } = await lookupPassByTokenOrPhone({ phoneDigits: digits });
    const verdict = computeClearanceVerdict(guest, invitation);
    const text = formatTelegramStayCard({ guest, invitation, verdict, botUsername });
    await tgApi(
      token,
      'sendMessage',
      { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true },
      fetchImpl
    );
    return { handled: true, lookup: 'contact' };
  }

  const rawText = String(msg.text || '').trim();
  const passMatch = rawText.match(/\b(PASS-[A-Z0-9]{4,12})\b/i);
  if (passMatch) {
    const passToken = passMatch[1].toUpperCase();
    const { guest, invitation } = await lookupPassByTokenOrPhone({ passToken });
    const verdict = computeClearanceVerdict(guest, invitation);
    const text = formatTelegramStayCard({ guest, invitation, verdict, botUsername });
    await tgApi(
      token,
      'sendMessage',
      { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true },
      fetchImpl
    );
    return { handled: true, lookup: 'passToken', passToken };
  }

  if (rawText.startsWith('/start') && rawText.trim() === '/start') {
    await tgApi(
      token,
      'sendMessage',
      {
        chat_id: chatId,
        text: [
          `<b>GBI Visitor Stay Pass Bot</b>`,
          `Send your <code>PASS-XXXXXX</code> Stay ID, <b>Phone Number</b>, <b>Full Name</b>, or <b>FIN / Passport #</b> to check your validity status (🟢 Green / 🟡 Yellow / 🔴 Red).`,
          `You can also tap <b>Share My Phone Number</b> below to find your pass automatically.`,
          `<i>Your Telegram Chat ID:</i> <code>${escapeHtml(chatId)}</code>`,
        ].join('\n\n'),
        parse_mode: 'HTML',
        reply_markup: {
          keyboard: [[{ text: '📱 Share My Phone Number', request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true,
        },
      },
      fetchImpl
    );
    return { handled: true, lookup: 'help' };
  }

  if (rawText.startsWith('/help') || rawText === '/check') {
    await tgApi(
      token,
      'sendMessage',
      {
        chat_id: chatId,
        text: `Reply with your <code>PASS-XXXXXX</code>, phone number, full name, or FIN/Passport # to check your stay status.`,
        parse_mode: 'HTML',
      },
      fetchImpl
    );
    return { handled: true, lookup: 'help' };
  }

  // Flexible recovery lookup: handles `/find <query>`, `/check <query>`, phone, name, or ID/FIN
  const cleanSearch = rawText.replace(/^\/(find|check|start)\s+/i, '').trim();
  if (cleanSearch.length >= 3 && !cleanSearch.startsWith('/')) {
    const { guest, invitation } = await lookupPassByTokenOrPhone({ query: cleanSearch });
    const verdict = computeClearanceVerdict(guest, invitation);
    const text = formatTelegramStayCard({ guest, invitation, verdict, botUsername });
    await tgApi(
      token,
      'sendMessage',
      { chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true },
      fetchImpl
    );
    return { handled: true, lookup: 'flexible', query: cleanSearch };
  }

  return { handled: false };
}

let pollTimer = null;
let pollingActive = false;
let lastOffset = 0;

function stopTelegramPolling() {
  pollingActive = false;
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}

async function pollLoop() {
  if (!pollingActive) return;
  let delayMs = 1500;
  try {
    const cfg = await getEffectiveBotConfig();
    if (!cfg.telegramEnabled || !cfg.telegramBotToken || !cfg.telegramPollingEnabled) {
      stopTelegramPolling();
      return;
    }

    if (!cfg.telegramBotUsername) {
      cfg.telegramBotUsername = await syncTelegramBotIdentity(cfg.telegramBotToken);
    }

    const res = await fetch(
      `https://api.telegram.org/bot${cfg.telegramBotToken}/getUpdates?timeout=20&offset=${lastOffset}`,
      { signal: AbortSignal.timeout(25000) }
    );
    const json = await res.json().catch(() => null);
    if (res.ok && json?.ok && Array.isArray(json.result)) {
      for (const upd of json.result) {
        lastOffset = Math.max(lastOffset, Number(upd.update_id) + 1);
        await handleTelegramUpdate(upd, { token: cfg.telegramBotToken, cfg }).catch((err) => {
          console.error('[TelegramBot] Update handler error:', err.message);
        });
      }
      delayMs = 200;
    } else {
      delayMs = 5000;
    }
  } catch {
    delayMs = 5000;
  }
  if (pollingActive) {
    pollTimer = setTimeout(() => void pollLoop(), delayMs);
  }
}

async function startTelegramPolling() {
  if (env.NODE_ENV === 'test') return;
  stopTelegramPolling();
  const cfg = await getEffectiveBotConfig().catch(() => null);
  if (!cfg?.telegramEnabled || !cfg?.telegramBotToken || !cfg?.telegramPollingEnabled) return;
  await syncTelegramBotIdentity(cfg.telegramBotToken);
  pollingActive = true;
  pollTimer = setTimeout(() => void pollLoop(), 500);
}

module.exports = {
  formatTelegramStayCard,
  syncTelegramBotIdentity,
  handleTelegramUpdate,
  startTelegramPolling,
  stopTelegramPolling,
};

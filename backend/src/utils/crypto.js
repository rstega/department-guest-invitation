const crypto = require('crypto');
const { env } = require('../config/env');

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const KEY = Buffer.from(env.ENCRYPTION_KEY, 'hex');

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const MAX_PHOTO_DATA_URL_LENGTH = 350_000;

/**
 * Encrypt sensitive string data at rest using AES-256-GCM.
 * Format: <ivHex>:<authTagHex>:<cipherHex>
 */
function encrypt(text) {
  if (!text) return null;
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);
  const encrypted = Buffer.concat([cipher.update(String(text), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypt AES-256-GCM ciphertext produced by encrypt().
 */
function decrypt(ciphertext) {
  if (!ciphertext) return null;
  const parts = String(ciphertext).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted payload');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const decipher = crypto.createDecipheriv(ALGORITHM, KEY, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

/**
 * Compute HMAC-SHA256 signature for outbound webhook payloads.
 */
function signWebhookPayload(secret, payload) {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

/**
 * Validate embedded visitor photo data URLs strictly (rejects SVG / HTML / huge payloads).
 */
function sanitizePhotoDataUrl(value) {
  if (!value || typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_PHOTO_DATA_URL_LENGTH) {
    return '';
  }
  if (!SAFE_IMAGE_DATA_URL_RE.test(trimmed)) {
    return '';
  }
  return trimmed;
}

/**
 * Mask sensitive token/secret strings for admin display.
 */
function maskSecret(value) {
  if (!value) return '';
  const str = String(value);
  if (str.length <= 8) return '********';
  return `${str.slice(0, 4)}...${str.slice(-4)}`;
}

module.exports = {
  encrypt,
  decrypt,
  signWebhookPayload,
  sanitizePhotoDataUrl,
  maskSecret,
};

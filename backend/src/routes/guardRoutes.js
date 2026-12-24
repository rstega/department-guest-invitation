const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const { fromNodeHeaders } = require('better-auth/node');
const SecurityGuard = require('../models/SecurityGuard');
const GateTerminalToken = require('../models/GateTerminalToken');
const { env } = require('../config/env');
const { requirePermission } = require('../middleware/auth');
const { KIOSK_GUARD_PERMISSIONS } = require('../middleware/auth');
const {
  hashPin,
  verifyPin,
  hashToken,
  signKioskSession,
  parseCookies,
  sanitizePhotoDataUrl,
} = require('../utils/crypto');
const { recordAudit } = require('../services/auditService');
const { AppError } = require('../utils/errors');

const optStr = (max = 120) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || '');

const guardCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Guard full name is required').max(120),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits'),
  badgeId: optStr(40),
  idType: z.enum(['badge', 'fayda', 'passport', 'national_id']).optional().default('badge'),
  idNumber: optStr(64),
  phoneNumber: optStr(32),
  shift: z.enum(['Morning', 'Afternoon', 'Night', 'Rotational']).optional().default('Morning'),
  notes: optStr(500),
  photoDataUrl: optStr(350000),
  isActive: z.boolean().optional().default(true),
});

const guardUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  pin: z.string().regex(/^\d{4}$/, 'PIN must be exactly 4 digits').optional().or(z.literal('')),
  badgeId: optStr(40),
  idType: z.enum(['badge', 'fayda', 'passport', 'national_id']).optional(),
  idNumber: optStr(64),
  phoneNumber: optStr(32),
  shift: z.enum(['Morning', 'Afternoon', 'Night', 'Rotational']).optional(),
  notes: optStr(500),
  photoDataUrl: optStr(350000),
  isActive: z.boolean().optional(),
});

const terminalCreateSchema = z.object({
  label: z.string().trim().min(2).max(80).optional().default('Main Gate Terminal'),
  expiresInHours: z.coerce.number().min(0.25).max(168).optional().default(12),
  activateHere: z.boolean().optional().default(true),
});

const pinLoginSchema = z.object({
  guardId: z.string().trim().min(1, 'Select your guard profile'),
  pin: z.string().regex(/^\d{4}$/, 'Enter your 4-digit PIN'),
});

function setCookie(res, name, value, { maxAgeMs }) {
  res.cookie(name, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
    maxAge: maxAgeMs,
  });
}

function clearCookie(res, name) {
  res.clearCookie(name, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    path: '/',
  });
}

async function resolveValidTerminal(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashToken(rawToken.trim());
  const terminal = await GateTerminalToken.findOne({ tokenHash }).lean();
  if (!terminal || terminal.revokedAt) return null;
  if (new Date(terminal.expiresAt).getTime() <= Date.now()) return null;
  return terminal;
}

function createGuardRoutes({ getAuth, requireAuth, pinLimiter }) {
  const router = express.Router();

  // ==========================================================
  // GUARD ROSTER CRUD (Lead Security / Gatekeeper / Admin)
  // ==========================================================
  router.get('/guards', requireAuth, requirePermission('guard_roster', 'read'), async (_req, res, next) => {
    try {
      const guards = await SecurityGuard.find().sort({ isActive: -1, fullName: 1 }).lean();
      res.json(guards);
    } catch (err) {
      next(err);
    }
  });

  router.post('/guards', requireAuth, requirePermission('guard_roster', 'create'), async (req, res, next) => {
    try {
      const data = guardCreateSchema.parse(req.body);
      const safePhoto = sanitizePhotoDataUrl(data.photoDataUrl);

      const created = await SecurityGuard.create({
        fullName: data.fullName,
        badgeId: data.badgeId,
        idType: data.idType,
        idNumber: data.idNumber,
        phoneNumber: data.phoneNumber,
        shift: data.shift,
        notes: data.notes,
        photoDataUrl: safePhoto,
        pinHash: hashPin(data.pin),
        isActive: data.isActive,
        createdByName: req.user.fullName,
        updatedByName: req.user.fullName,
      });

      await recordAudit({
        user: req.user,
        action: 'guard_created',
        details: `Registered security guard ${created.fullName}${created.badgeId ? ` (${created.badgeId})` : ''}`,
      });

      const clean = await SecurityGuard.findById(created._id).lean();
      res.status(201).json(clean);
    } catch (err) {
      next(err);
    }
  });

  router.put('/guards/:id', requireAuth, requirePermission('guard_roster', 'update'), async (req, res, next) => {
    try {
      const data = guardUpdateSchema.parse(req.body);
      const guard = await SecurityGuard.findById(req.params.id).select('+pinHash');
      if (!guard) {
        throw new AppError({ statusCode: 404, code: 'NOT_FOUND', message: 'Security guard not found' });
      }

      if (data.fullName) guard.fullName = data.fullName;
      if (data.badgeId !== undefined) guard.badgeId = data.badgeId;
      if (data.idType) guard.idType = data.idType;
      if (data.idNumber !== undefined) guard.idNumber = data.idNumber;
      if (data.phoneNumber !== undefined) guard.phoneNumber = data.phoneNumber;
      if (data.shift) guard.shift = data.shift;
      if (data.notes !== undefined) guard.notes = data.notes;
      if (typeof data.isActive === 'boolean') guard.isActive = data.isActive;

      if (data.photoDataUrl !== undefined) {
        guard.photoDataUrl = data.photoDataUrl ? sanitizePhotoDataUrl(data.photoDataUrl) : '';
      }
      if (data.pin && /^\d{4}$/.test(data.pin)) {
        guard.pinHash = hashPin(data.pin);
        guard.failedAttempts = 0;
        guard.lockedUntil = null;
      }

      guard.updatedByName = req.user.fullName;
      await guard.save();

      await recordAudit({
        user: req.user,
        action: 'guard_updated',
        details: `Updated security guard ${guard.fullName}`,
      });

      const clean = await SecurityGuard.findById(guard._id).lean();
      res.json(clean);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/guards/:id', requireAuth, requirePermission('guard_roster', 'delete'), async (req, res, next) => {
    try {
      const deleted = await SecurityGuard.findByIdAndDelete(req.params.id);
      if (!deleted) {
        throw new AppError({ statusCode: 404, code: 'NOT_FOUND', message: 'Security guard not found' });
      }
      await recordAudit({
        user: req.user,
        action: 'guard_deleted',
        details: `Removed security guard ${deleted.fullName}`,
      });
      res.json({ message: `Removed guard: ${deleted.fullName}` });
    } catch (err) {
      next(err);
    }
  });

  // ==========================================================
  // GATE TERMINAL EXPIRING TOKENS & SWITCH-TO-KIOSK LOGOUT
  // ==========================================================
  router.get('/guards/terminals', requireAuth, requirePermission('guard_kiosk', 'manage_token'), async (_req, res, next) => {
    try {
      const list = await GateTerminalToken.find()
        .select('-tokenHash')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean();
      const now = Date.now();
      res.json(
        list.map((t) => ({
          ...t,
          isActive: !t.revokedAt && new Date(t.expiresAt).getTime() > now,
        }))
      );
    } catch (err) {
      next(err);
    }
  });

  router.post('/guards/terminals', requireAuth, requirePermission('guard_kiosk', 'manage_token'), async (req, res, next) => {
    try {
      const data = terminalCreateSchema.parse(req.body || {});
      const rawToken = `gbi_gate_${crypto.randomBytes(24).toString('hex')}`;
      const maxAgeMs = Math.round(data.expiresInHours * 3600 * 1000);
      const expiresAt = new Date(Date.now() + maxAgeMs);

      const terminal = await GateTerminalToken.create({
        tokenHash: hashToken(rawToken),
        label: data.label,
        issuedById: req.user.id,
        issuedByName: req.user.fullName,
        expiresAt,
      });

      if (data.activateHere) {
        setCookie(res, 'gbi_gate_terminal', rawToken, { maxAgeMs });
      }

      await recordAudit({
        user: req.user,
        action: 'kiosk_token_issued',
        details: `Issued expiring Gate Kiosk token "${terminal.label}" (${data.expiresInHours}h)`,
      });

      res.status(201).json({
        _id: terminal._id,
        label: terminal.label,
        expiresAt: terminal.expiresAt,
        token: rawToken,
        kioskUrl: `/?kiosk=${encodeURIComponent(rawToken)}`,
      });
    } catch (err) {
      next(err);
    }
  });

  // Dedicated "Logout to Security Guards Kiosk" action
  router.post('/guards/terminals/switch', requireAuth, requirePermission('guard_kiosk', 'manage_token'), async (req, res, next) => {
    try {
      const data = terminalCreateSchema.parse(req.body || {});
      const rawToken = `gbi_gate_${crypto.randomBytes(24).toString('hex')}`;
      const maxAgeMs = Math.round(data.expiresInHours * 3600 * 1000);
      const expiresAt = new Date(Date.now() + maxAgeMs);

      const terminal = await GateTerminalToken.create({
        tokenHash: hashToken(rawToken),
        label: data.label,
        issuedById: req.user.id,
        issuedByName: req.user.fullName,
        expiresAt,
      });

      // Sign out the Lead Security Guard's Better Auth session & clear any prior guard session
      await getAuth()
        .api.signOut({ headers: fromNodeHeaders(req.headers) })
        .catch(() => {});
      clearCookie(res, 'better-auth.session_token');
      clearCookie(res, '__Secure-better-auth.session_token');
      clearCookie(res, 'gbi_guard_session');

      setCookie(res, 'gbi_gate_terminal', rawToken, { maxAgeMs });

      await recordAudit({
        user: req.user,
        action: 'kiosk_switched',
        details: `Lead security switched device to Guard PIN Kiosk (${terminal.label}, expires ${expiresAt.toISOString()})`,
      });

      res.json({
        unlocked: true,
        label: terminal.label,
        expiresAt: terminal.expiresAt,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/guards/terminals/:id', requireAuth, requirePermission('guard_kiosk', 'manage_token'), async (req, res, next) => {
    try {
      const terminal = await GateTerminalToken.findById(req.params.id);
      if (!terminal) {
        throw new AppError({ statusCode: 404, code: 'NOT_FOUND', message: 'Terminal token not found' });
      }
      terminal.revokedAt = new Date();
      await terminal.save();

      await recordAudit({
        user: req.user,
        action: 'kiosk_token_revoked',
        details: `Revoked Gate Kiosk token "${terminal.label}"`,
      });

      res.json({ message: `Revoked terminal "${terminal.label}"` });
    } catch (err) {
      next(err);
    }
  });

  // ==========================================================
  // GUARD KIOSK FACE GRID + 4-DIGIT PIN LOGIN
  // ==========================================================
  router.get('/guards/kiosk/status', async (req, res, next) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : '';
      const rawToken = queryToken || cookies.gbi_gate_terminal || '';

      const terminal = await resolveValidTerminal(rawToken);
      if (!terminal) {
        return res.json({ unlocked: false, guards: [] });
      }

      // If accessed via expiring link token (?token=...), upgrade it to httpOnly cookie
      if (queryToken) {
        const remainingMs = Math.max(60000, new Date(terminal.expiresAt).getTime() - Date.now());
        setCookie(res, 'gbi_gate_terminal', rawToken, { maxAgeMs: remainingMs });
      }

      const guards = await SecurityGuard.find({ isActive: true })
        .select('fullName badgeId shift photoDataUrl idType idNumber')
        .sort({ fullName: 1 })
        .lean();

      res.json({
        unlocked: true,
        label: terminal.label,
        expiresAt: terminal.expiresAt,
        issuedByName: terminal.issuedByName,
        guards,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/guards/kiosk/pin-login', pinLimiter, async (req, res, next) => {
    try {
      const cookies = parseCookies(req.headers.cookie);
      const terminal = await resolveValidTerminal(cookies.gbi_gate_terminal);
      if (!terminal) {
        throw new AppError({
          statusCode: 403,
          code: 'TERMINAL_LOCKED',
          message: 'Gate terminal token is missing or expired. Lead Security must sign in to authorize this terminal.',
        });
      }

      const { guardId, pin } = pinLoginSchema.parse(req.body);
      const guard = await SecurityGuard.findById(guardId).select('+pinHash');
      if (!guard || !guard.isActive) {
        throw new AppError({ statusCode: 401, code: 'INVALID_PIN', message: 'Invalid guard profile or PIN.' });
      }

      if (guard.lockedUntil && new Date(guard.lockedUntil).getTime() > Date.now()) {
        throw new AppError({
          statusCode: 429,
          code: 'PIN_LOCKED',
          message: 'Too many incorrect PIN attempts. Try again in a few minutes or ask Lead Security.',
        });
      }

      if (!verifyPin(pin, guard.pinHash)) {
        guard.failedAttempts = (guard.failedAttempts || 0) + 1;
        if (guard.failedAttempts >= 5) {
          guard.lockedUntil = new Date(Date.now() + 5 * 60 * 1000);
          guard.failedAttempts = 0;
        }
        await guard.save();
        throw new AppError({ statusCode: 401, code: 'INVALID_PIN', message: 'Incorrect 4-digit PIN.' });
      }

      guard.failedAttempts = 0;
      guard.lockedUntil = null;
      guard.lastLoginAt = new Date();
      await guard.save();

      const maxSessionMs = Math.min(
        4 * 3600 * 1000,
        Math.max(60000, new Date(terminal.expiresAt).getTime() - Date.now())
      );
      const exp = Date.now() + maxSessionMs;
      const cookieToken = signKioskSession({
        guardId: String(guard._id),
        terminalId: String(terminal._id),
        exp,
      });

      setCookie(res, 'gbi_guard_session', cookieToken, { maxAgeMs: maxSessionMs });

      await recordAudit({
        user: {
          id: `guard:${guard._id}`,
          fullName: guard.fullName,
          role: 'gate_guard',
        },
        action: 'guard_pin_login',
        details: `Guard ${guard.fullName} signed in via PIN on ${terminal.label}`,
      });

      res.json({
        user: {
          id: `guard:${guard._id}`,
          _id: String(guard._id),
          guardId: String(guard._id),
          name: guard.fullName,
          fullName: guard.fullName,
          phoneNumber: guard.phoneNumber || '',
          badgeId: guard.badgeId || '',
          shift: guard.shift || '',
          photoDataUrl: guard.photoDataUrl || '',
          role: 'gate_guard',
          roleName: 'Gate Guard (PIN)',
          departmentId: null,
          isActive: true,
          isGuardKioskSession: true,
          terminalLabel: terminal.label,
          terminalExpiresAt: terminal.expiresAt,
        },
        permissions: KIOSK_GUARD_PERMISSIONS,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/guards/kiosk/lock', async (_req, res) => {
    clearCookie(res, 'gbi_guard_session');
    res.json({ locked: true });
  });

  return router;
}

module.exports = { createGuardRoutes };

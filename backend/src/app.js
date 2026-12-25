const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { toNodeHandler } = require('better-auth/node');
const { allowedOrigins, env } = require('./config/env');
const { createAuthMiddleware, resolveSession } = require('./middleware/auth');
const { createAdminRoutes } = require('./routes/adminRoutes');
const { createInvitationRoutes } = require('./routes/invitationRoutes');
const { createHistoryRoutes } = require('./routes/historyRoutes');
const { createGuardRoutes } = require('./routes/guardRoutes');
const { errorHandler } = require('./utils/errors');

function createApp({ getDb, getAuth }) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'wasm-unsafe-eval'", 'blob:'],
          workerSrc: ["'self'", 'blob:'],
          imgSrc: ["'self'", 'data:image/webp', 'data:image/png', 'data:image/jpeg', 'blob:'],
          connectSrc: ["'self'", ...allowedOrigins],
        },
      },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  const isTest = env.NODE_ENV === 'test';
  const noopLimiter = (_req, _res, next) => next();

  const apiLimiter = isTest
    ? noopLimiter
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 600,
        standardHeaders: true,
        legacyHeaders: false,
      });

  const authLimiter = isTest
    ? noopLimiter
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
        message: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Please wait a few minutes.' },
      });

  const lookupLimiter = isTest
    ? noopLimiter
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 40,
        standardHeaders: true,
        legacyHeaders: false,
        message: { code: 'RATE_LIMITED', message: 'Too many lookup requests. Please wait a few minutes.' },
      });

  const pinLimiter = isTest
    ? noopLimiter
    : rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 25,
        standardHeaders: true,
        legacyHeaders: false,
        message: { code: 'RATE_LIMITED', message: 'Too many PIN attempts. Please wait a few minutes.' },
      });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authLimiter);

  // Mount Better Auth handler BEFORE express.json() (Express 5 requires *splat)
  app.all('/api/auth/*splat', (req, res) => {
    const auth = getAuth();
    return toNodeHandler(auth)(req, res);
  });

  app.use(express.json({ limit: '1mb' }));

  app.get('/', (_req, res) => {
    res.json({ message: 'GBI Department Visitor & Gate Access API', health: '/api/health' });
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  const requireAuth = createAuthMiddleware(getAuth);

  // Passive session check returning 200 so unauthenticated page loads avoid 401 console noise
  app.get('/api/session', async (req, res) => {
    const result = await resolveSession(req, getAuth);
    if (result.status === 'authenticated') {
      return res.json({
        authenticated: true,
        user: result.user,
        permissions: result.permissions,
      });
    }
    return res.json({
      authenticated: false,
      user: null,
      permissions: {},
    });
  });

  app.get('/api/me', requireAuth, (req, res) => {
    res.json({
      user: req.user,
      permissions: req.permissions,
    });
  });

  app.use('/api', createAdminRoutes({ getDb, getAuth, requireAuth }));
  app.use('/api', createInvitationRoutes({ requireAuth, lookupLimiter }));
  app.use('/api', createHistoryRoutes({ requireAuth }));
  app.use('/api', createGuardRoutes({ getAuth, requireAuth, pinLimiter }));

  app.use((_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', message: 'API route not found' });
  });

  app.use(errorHandler);

  return app;
}

module.exports = { createApp };

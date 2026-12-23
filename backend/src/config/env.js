const crypto = require('crypto');
const { z } = require('zod');

const isProd = process.env.NODE_ENV === 'production';

// Deterministic development fallbacks so local runs boot cleanly without secrets committed.
const DEV_AUTH_SECRET = 'dev-only-better-auth-secret-change-in-production-32bytes';
const DEV_ENCRYPTION_KEY = crypto.createHash('sha256').update('dev-only-gbi-encryption-key').digest('hex');

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  MONGO_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/gbi_guests'),
  BETTER_AUTH_SECRET: z
    .string()
    .min(32, 'BETTER_AUTH_SECRET must be at least 32 characters')
    .default(DEV_AUTH_SECRET),
  BETTER_AUTH_URL: z.string().url().default('http://localhost:5000'),
  FRONTEND_ORIGIN: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173'),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, 'ENCRYPTION_KEY must be 64 hex characters (32 bytes)')
    .default(DEV_ENCRYPTION_KEY),
  TELEGRAM_BOT_TOKEN: z.string().optional().default(''),
  TELEGRAM_DEFAULT_CHAT_ID: z.string().optional().default(''),
  BOT_WEBHOOK_URL: z.string().optional().default(''),
  BOT_WEBHOOK_SECRET: z.string().optional().default(''),
  SMS_API_URL: z.string().optional().default(''),
  SMS_API_KEY: z.string().optional().default(''),
  SMS_SENDER_ID: z.string().optional().default('GBI-GATE'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
  throw new Error(`Invalid environment configuration: ${details}`);
}

const env = parsed.data;

if (isProd) {
  if (env.BETTER_AUTH_SECRET === DEV_AUTH_SECRET) {
    throw new Error('Production requires a custom BETTER_AUTH_SECRET');
  }
  if (env.ENCRYPTION_KEY === DEV_ENCRYPTION_KEY) {
    throw new Error('Production requires a custom ENCRYPTION_KEY');
  }
}

const allowedOrigins = Array.from(
  new Set(
    env.FRONTEND_ORIGIN.split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .concat(env.BETTER_AUTH_URL)
  )
);

module.exports = { env, allowedOrigins };

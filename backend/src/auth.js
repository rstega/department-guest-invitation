const { betterAuth } = require('better-auth');
const { mongodbAdapter } = require('better-auth/adapters/mongodb');
const { admin, username } = require('better-auth/plugins');
const { env, allowedOrigins } = require('./config/env');
const { ac, betterAuthRoles } = require('./rbac/permissions');

function createAuth(db) {
  if (!db) {
    throw new Error('MongoDB Db instance is required to initialize Better Auth');
  }

  return betterAuth({
    appName: 'GBI Visitor Access & Gate Portal',
    database: mongodbAdapter(db, { transaction: false }),
    secret: env.BETTER_AUTH_SECRET,
    baseURL: env.BETTER_AUTH_URL,
    trustedOrigins: allowedOrigins,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
    },
    user: {
      additionalFields: {
        phoneNumber: {
          type: 'string',
          required: false,
          defaultValue: '',
        },
        departmentId: {
          type: 'string',
          required: false,
          defaultValue: '',
        },
        customRole: {
          type: 'string',
          required: false,
          defaultValue: '',
        },
        isActive: {
          type: 'boolean',
          required: false,
          defaultValue: true,
        },
      },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 24,
    },
    advanced: {
      useSecureCookies: env.NODE_ENV === 'production',
    },
    plugins: [
      username({
        minUsernameLength: 3,
        maxUsernameLength: 36,
        usernameValidator: (val) => /^[a-zA-Z0-9+_.@-]+$/.test(val),
        usernameNormalization: (val) => val.trim().toLowerCase(),
      }),
      admin({
        ac,
        roles: betterAuthRoles,
        adminRoles: ['admin'],
        defaultRole: 'user',
      }),
    ],
  });
}

module.exports = { createAuth };

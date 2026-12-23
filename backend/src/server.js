require('dotenv').config();
const mongoose = require('mongoose');
const { env } = require('./config/env');
const { createAuth } = require('./auth');
const { createApp } = require('./app');
const Role = require('./models/Role');
const { SYSTEM_ROLE_DEFINITIONS } = require('./rbac/permissions');
const { startTelegramPolling } = require('./services/telegramBotRunner');

async function ensureSystemRoles() {
  for (const [slug, def] of Object.entries(SYSTEM_ROLE_DEFINITIONS)) {
    const exists = await Role.findOne({ slug }).lean();
    if (!exists) {
      await Role.create({
        slug,
        name: def.name,
        description: def.description,
        permissions: def.permissions,
        isSystem: true,
      });
    }
  }
}

async function start() {
  await mongoose.connect(env.MONGO_URI);
  console.log('MongoDB connected');

  const db = mongoose.connection.getClient().db();
  const auth = createAuth(db);

  try {
    const col = mongoose.connection.collection('guestmembers');
    await col.updateMany({ passToken: '' }, { $unset: { passToken: '' } });
    await col.dropIndex('passToken_1').catch(() => {});
    await col.createIndex({ passToken: 1 }, { unique: true, sparse: true });
  } catch (idxErr) {
    console.error('Index sync warning:', idxErr.message);
  }

  await ensureSystemRoles();

  const app = createApp({
    getDb: () => db,
    getAuth: () => auth,
  });

  app.listen(env.PORT, () => {
    console.log(`Server running on http://localhost:${env.PORT}`);
    void startTelegramPolling();
  });
}

start().catch((err) => {
  console.error('Fatal startup error:', err);
  process.exit(1);
});

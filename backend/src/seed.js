require('dotenv').config();
const mongoose = require('mongoose');
const { env } = require('./config/env');
const { createAuth } = require('./auth');
const Department = require('./models/Department');
const Invitation = require('./models/Invitation');
const GuestMember = require('./models/GuestMember');
const AuditLog = require('./models/AuditLog');
const Role = require('./models/Role');
const BotSettings = require('./models/BotSettings');
const NotificationLog = require('./models/NotificationLog');
const SecurityGuard = require('./models/SecurityGuard');
const GateTerminalToken = require('./models/GateTerminalToken');
const { SYSTEM_ROLE_DEFINITIONS } = require('./rbac/permissions');
const { createStaffUser } = require('./services/staffService');
const { hashPin } = require('./utils/crypto');

async function seed() {
  await mongoose.connect(env.MONGO_URI);
  const db = mongoose.connection.getClient().db();
  const auth = createAuth(db);

  console.log('Connected to MongoDB for seeding...');

  await Promise.all([
    Department.deleteMany({}),
    Invitation.deleteMany({}),
    GuestMember.deleteMany({}),
    AuditLog.deleteMany({}),
    Role.deleteMany({}),
    BotSettings.deleteMany({}),
    NotificationLog.deleteMany({}),
    SecurityGuard.deleteMany({}),
    GateTerminalToken.deleteMany({}),
    db.collection('user').deleteMany({}),
    db.collection('session').deleteMany({}),
    db.collection('account').deleteMany({}),
    db.collection('verification').deleteMany({}),
  ]);

  for (const [slug, def] of Object.entries(SYSTEM_ROLE_DEFINITIONS)) {
    await Role.create({
      slug,
      name: def.name,
      description: def.description,
      permissions: def.permissions,
      isSystem: true,
    });
  }

  const [engDept, hrDept, secDept] = await Department.insertMany([
    { name: 'Engineering', code: 'ENG', building: 'Block A', floor: '2nd Floor' },
    { name: 'Human Resources', code: 'HR', building: 'Main Admin', floor: '1st Floor' },
    { name: 'Security & Operations', code: 'SEC', building: 'Main Gate', floor: 'Ground Floor' },
  ]);

  await createStaffUser(db, auth, {
    fullName: 'System Admin',
    phoneNumber: '+251900000001',
    email: 'admin@gbi.local',
    password: 'admin1234',
    role: 'admin',
    departmentId: '',
  });

  await createStaffUser(db, auth, {
    fullName: 'Engineering Lead',
    phoneNumber: '+251900000002',
    email: 'eng.lead@gbi.local',
    password: 'lead1234',
    role: 'department_lead',
    departmentId: String(engDept._id),
  });

  await createStaffUser(db, auth, {
    fullName: 'Main Gatekeeper',
    phoneNumber: '+251900000003',
    email: 'gatekeeper@gbi.local',
    password: 'gate1234',
    role: 'gatekeeper',
    departmentId: '',
  });

  await createStaffUser(db, auth, {
    fullName: 'Door Security Officer',
    phoneNumber: '+251900000004',
    email: 'security@gbi.local',
    password: 'sec12345',
    role: 'security',
    departmentId: String(secDept._id),
  });

  await BotSettings.create({
    key: 'default',
    telegramEnabled: Boolean(env.TELEGRAM_BOT_TOKEN),
    telegramDefaultChatId: env.TELEGRAM_DEFAULT_CHAT_ID || '',
    webhookEnabled: Boolean(env.BOT_WEBHOOK_URL),
    webhookUrl: env.BOT_WEBHOOK_URL || '',
    notifyOnArrival: true,
    notifyOnDoorRequest: true,
    notifyOnInvitationCreated: false,
    notifyOnDecision: true,
  });

  await SecurityGuard.insertMany([
    {
      fullName: 'Tadesse Bekele',
      badgeId: 'GRD-101',
      idType: 'badge',
      idNumber: 'EMP-101',
      phoneNumber: '+251911000101',
      shift: 'Morning',
      notes: 'Main Gate Post A — Verified Fayda & Badge on file.',
      pinHash: hashPin('1234'),
      isActive: true,
      createdByName: 'System Seed',
      updatedByName: 'System Seed',
    },
    {
      fullName: 'Dawit Alemu',
      badgeId: 'GRD-102',
      idType: 'badge',
      idNumber: 'EMP-102',
      phoneNumber: '+251911000102',
      shift: 'Afternoon',
      notes: 'Main Gate Post B — Afternoon/Evening shift.',
      pinHash: hashPin('5678'),
      isActive: true,
      createdByName: 'System Seed',
      updatedByName: 'System Seed',
    },
  ]);

  console.log('Seed complete!');
  console.log('Admin:      +251900000001 / admin1234');
  console.log('Dept Lead:  +251900000002 / lead1234  (Engineering)');
  console.log('Gatekeeper: +251900000003 / gate1234');
  console.log('Security:   +251900000004 / sec12345');
  console.log('Guards PIN: Tadesse Bekele (1234), Dawit Alemu (5678)');
  console.log('HR Dept:    ', hrDept.name);

  await mongoose.disconnect();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});

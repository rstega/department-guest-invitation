import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { createAuth } = require('../auth');
const { createApp } = require('../app');
const Department = require('../models/Department');
const Invitation = require('../models/Invitation');
const GuestMember = require('../models/GuestMember');
const AuditLog = require('../models/AuditLog');
const Role = require('../models/Role');
const BotSettings = require('../models/BotSettings');
const NotificationLog = require('../models/NotificationLog');
const SecurityGuard = require('../models/SecurityGuard');
const GateTerminalToken = require('../models/GateTerminalToken');
const { SYSTEM_ROLE_DEFINITIONS } = require('../rbac/permissions');
const { createStaffUser } = require('../services/staffService');
const { parseFaydaQr } = require('../utils/fayda');
const { parseMrz } = require('../utils/mrz');
const { encrypt, decrypt, sanitizePhotoDataUrl } = require('../utils/crypto');
const { handleTelegramUpdate } = require('../services/telegramBotRunner');

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/gbi_guests_test';

// Valid 1x1 WebP base64url (>32 chars) for Fayda QR test payload
const SAMPLE_WEBP_B64URL = 'UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ__73v_-BiOh_AAA';
const SAMPLE_FAYDA_QR = `${SAMPLE_WEBP_B64URL}:DLT:Abebe Bikila:V:1:G:M:A:FIN987654321:D:1990/05/12:SIGN:eyJhbGciOiJIUzI1NiJ9`;

const SAMPLE_PASSPORT_MRZ = [
  'P<ETHBIKILA<<ABEBE<<<<<<<<<<<<<<<<<<<<<<<<<<',
  'EP12345674ETH9005121M3001015<<<<<<<<<<<<<<04',
].join('\n');

describe('Unit: Fayda QR, Passport MRZ & Security Crypto', () => {
  it('parses a Fayda QR string and extracts photo data URL, name, FIN, sex, DOB', () => {
    const parsed = parseFaydaQr(SAMPLE_FAYDA_QR);
    expect(parsed).not.toBeNull();
    expect(parsed.name).toBe('Abebe Bikila');
    expect(parsed.fin).toBe('FIN987654321');
    expect(parsed.sex).toBe('M');
    expect(parsed.dateOfBirth).toBe('1990-05-12');
    expect(parsed.photoDataUrl).toMatch(/^data:image\/webp;base64,/);
  });

  it('rejects non-Fayda strings', () => {
    expect(parseFaydaQr('hello-world')).toBeNull();
    expect(parseFaydaQr('')).toBeNull();
  });

  it('parses an ICAO TD3 passport MRZ', () => {
    const parsed = parseMrz(SAMPLE_PASSPORT_MRZ);
    expect(parsed).not.toBeNull();
    expect(parsed.documentType).toBe('passport');
    expect(parsed.documentNumber).toBe('EP1234567');
    expect(parsed.fullName).toBe('ABEBE BIKILA');
    expect(parsed.nationality).toBe('ETH');
    expect(parsed.dateOfBirth).toBe('1990-05-12');
    expect(parsed.expiryDate).toBe('2030-01-01');
  });

  it('encrypts and decrypts with AES-256-GCM and rejects tampered ciphertext', () => {
    const ct = encrypt('secret-fayda-token');
    expect(ct).toBeTruthy();
    expect(decrypt(ct)).toBe('secret-fayda-token');

    const tampered = ct.slice(0, -2) + (ct.endsWith('aa') ? 'bb' : 'aa');
    expect(() => decrypt(tampered)).toThrow();
  });

  it('blocks SVG / script data URLs in sanitizePhotoDataUrl', () => {
    expect(sanitizePhotoDataUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=')).toBe('');
    expect(sanitizePhotoDataUrl('javascript:alert(1)')).toBe('');
    const stdB64 = SAMPLE_WEBP_B64URL.replace(/-/g, '+').replace(/_/g, '/') + '=';
    expect(sanitizePhotoDataUrl(`data:image/webp;base64,${stdB64}`)).toBe(
      `data:image/webp;base64,${stdB64}`
    );
  });
});

describe('Integration: Better Auth, RBAC, Fayda Verify, Door Request & History', () => {
  let app;
  let db;
  let auth;
  let engDept;
  let hrDept;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    await mongoose.connect(TEST_MONGO_URI);
    db = mongoose.connection.getClient().db();
    auth = createAuth(db);
    app = createApp({ getDb: () => db, getAuth: () => auth });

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

    [engDept, hrDept] = await Department.insertMany([
      { name: 'Engineering', code: 'ENG', building: 'Block A', floor: '2nd Floor' },
      { name: 'Human Resources', code: 'HR', building: 'Main Admin', floor: '1st Floor' },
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
      departmentId: '',
    });
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  async function loginAs(username, password) {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/sign-in/username').send({ username, password });
    expect(res.status).toBe(200);
    return agent;
  }

  it('returns 200 authenticated:false on /api/session and 401 on /api/me when signed out, and 200 on both when signed in', async () => {
    const anonSession = await request(app).get('/api/session');
    expect(anonSession.status).toBe(200);
    expect(anonSession.body).toEqual({ authenticated: false, user: null, permissions: {} });

    const anonMe = await request(app).get('/api/me');
    expect(anonMe.status).toBe(401);

    const leadAgent = await loginAs('+251900000002', 'lead1234');
    const authSession = await leadAgent.get('/api/session');
    expect(authSession.status).toBe(200);
    expect(authSession.body.authenticated).toBe(true);
    expect(authSession.body.user.role).toBe('department_lead');
    expect(authSession.body.permissions.invitation).toContain('create');

    const authMe = await leadAgent.get('/api/me');
    expect(authMe.status).toBe(200);
    expect(authMe.body.user.role).toBe('department_lead');
    expect(authMe.body.permissions.invitation).toContain('create');
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/invitations');
    expect(res.status).toBe(401);
  });

  it('allows Admin to create a custom RBAC role and assign it to a new staff user', async () => {
    const adminAgent = await loginAs('+251900000001', 'admin1234');

    const roleRes = await adminAgent.post('/api/admin/roles').send({
      slug: 'history_auditor',
      name: 'History Auditor',
      description: 'Read-only access to all history and audit logs',
      permissions: {
        department: ['read'],
        history: ['read_all'],
      },
    });
    expect(roleRes.status).toBe(201);
    expect(roleRes.body.slug).toBe('history_auditor');

    const userRes = await adminAgent.post('/api/admin/users').send({
      fullName: 'Audit Reviewer',
      phoneNumber: '+251900000099',
      password: 'audit1234',
      role: 'history_auditor',
    });
    expect(userRes.status).toBe(201);
    expect(userRes.body.role).toBe('history_auditor');

    const auditorAgent = await loginAs('+251900000099', 'audit1234');
    const historyRes = await auditorAgent.get('/api/history');
    expect(historyRes.status).toBe(200);

    // Auditor should NOT be allowed to create invitations
    const forbiddenRes = await auditorAgent.post('/api/invitations').send({
      purpose: 'Unauthorized attempt',
      scheduledDate: new Date().toISOString(),
      guests: [{ fullName: 'Test Guest', phoneNumber: '+251911111111' }],
    });
    expect(forbiddenRes.status).toBe(403);
  });

  it('runs Fayda QR invitation -> Gatekeeper approval -> Verify Welcome -> Check-in -> History & Masked Public Lookup', async () => {
    const leadAgent = await loginAs('+251900000002', 'lead1234');
    const gateAgent = await loginAs('+251900000003', 'gate1234');
    const fayda = parseFaydaQr(SAMPLE_FAYDA_QR);

    const createRes = await leadAgent.post('/api/invitations').send({
      purpose: 'Architecture briefing',
      scheduledDate: new Date().toISOString(),
      guests: [
        {
          fullName: fayda.name,
          phoneNumber: '+251911223344',
          idType: 'fayda',
          idNumber: fayda.fin,
          dateOfBirth: fayda.dateOfBirth,
          sex: fayda.sex,
          nationality: 'ETH',
          photoDataUrl: fayda.photoDataUrl,
          rawCredential: fayda.raw,
        },
      ],
    });
    expect(createRes.status).toBe(201);
    const invId = createRes.body._id;

    // Verify before approval -> PENDING, trafficColor=yellow, welcome=false
    const preVerify = await gateAgent.post('/api/invitations/verify').send({
      faydaQrText: SAMPLE_FAYDA_QR,
    });
    expect(preVerify.status).toBe(200);
    expect(preVerify.body.clearance).toBe('PENDING');
    expect(preVerify.body.trafficColor).toBe('yellow');
    expect(preVerify.body.welcome).toBe(false);
    expect(preVerify.body.guest.photoDataUrl).toMatch(/^data:image\/webp;base64,/);

    // Gatekeeper approves
    const approveRes = await gateAgent.patch(`/api/invitations/${invId}/decision`).send({
      action: 'approve',
      feedback: 'Cleared for Block A',
    });
    expect(approveRes.status).toBe(200);
    const passToken = approveRes.body.guests[0].passToken;
    expect(passToken).toMatch(/^PASS-/);

    // Verify after approval -> WELCOME, trafficColor=green, welcome=true
    const postVerify = await gateAgent.post('/api/invitations/verify').send({
      faydaQrText: SAMPLE_FAYDA_QR,
    });
    expect(postVerify.status).toBe(200);
    expect(postVerify.body.clearance).toBe('WELCOME');
    expect(postVerify.body.trafficColor).toBe('green');
    expect(postVerify.body.welcome).toBe(true);
    expect(postVerify.body.invitation.departmentId.code).toBe('ENG');

    // Public lookup recovers lost pass via phone (09... matches +2519...), name, or Fayda QR while masking PII
    const shortLookup = await request(app).get('/api/invitations/lookup').query({ query: 'Ab' });
    expect(shortLookup.status).toBe(400);

    const phoneLookup = await request(app).get('/api/invitations/lookup').query({ query: '0911223344' });
    expect(phoneLookup.status).toBe(200);
    expect(phoneLookup.body.guest.passToken).toBe(passToken);
    expect(phoneLookup.body.guest.phoneNumber).toBeUndefined();

    const nameLookup = await request(app).get('/api/invitations/lookup').query({ query: 'Abebe Bikila' });
    expect(nameLookup.status).toBe(200);
    expect(nameLookup.body.guest.passToken).toBe(passToken);

    const faydaLookup = await request(app).get('/api/invitations/lookup').query({ faydaQrText: SAMPLE_FAYDA_QR });
    expect(faydaLookup.status).toBe(200);
    expect(faydaLookup.body.guest.passToken).toBe(passToken);

    const publicLookup = await request(app).get('/api/invitations/lookup').query({ passToken });
    expect(publicLookup.status).toBe(200);
    expect(publicLookup.body.trafficColor).toBe('green');
    expect(publicLookup.body.stayStatus).toBe('VALID');
    expect(publicLookup.body.invitation.validUntil).toBeTruthy();
    expect(publicLookup.body.welcome).toBe(true);
    expect(publicLookup.body.guest.fullName).toBe('Abebe B.');
    expect(publicLookup.body.guest.phoneNumber).toBeUndefined();
    expect(publicLookup.body.guest.idNumber).toBeUndefined();

    // Gatekeeper checks guest in -> returns stayPass for SMS/Telegram delivery
    const checkinRes = await gateAgent.post('/api/invitations/check-in').send({ passToken });
    expect(checkinRes.status).toBe(200);
    expect(checkinRes.body.guest.checkedIn).toBe(true);
    expect(checkinRes.body.stayPass.passToken).toBe(passToken);
    expect(checkinRes.body.stayPass.smsText).toContain(passToken);

    // Expired stay -> trafficColor=red
    await Invitation.findByIdAndUpdate(invId, { validUntil: new Date(Date.now() - 60000) });
    const expiredLookup = await request(app).get('/api/invitations/lookup').query({ passToken });
    expect(expiredLookup.status).toBe(200);
    expect(expiredLookup.body.trafficColor).toBe('red');
    expect(expiredLookup.body.stayStatus).toBe('EXPIRED');
    expect(expiredLookup.body.welcome).toBe(false);

    // History returns invitation + audit trail
    const histRes = await leadAgent.get('/api/history');
    expect(histRes.status).toBe(200);
    expect(histRes.body.items.length).toBeGreaterThanOrEqual(1);
    const found = histRes.body.items.find((i) => i._id === invId);
    expect(found).toBeTruthy();
    expect(found.auditLogs.map((a) => a.action)).toContain('checked_in');
  });

  it('allows Door Security to request entry to a precise department and Department Lead to approve', async () => {
    const secAgent = await loginAs('+251900000004', 'sec12345');
    const leadAgent = await loginAs('+251900000002', 'lead1234');
    const mrz = parseMrz(SAMPLE_PASSPORT_MRZ);

    const reqRes = await secAgent.post('/api/invitations/door-request').send({
      departmentId: String(engDept._id),
      purpose: 'Walk-in vendor delivery to Engineering',
      guest: {
        fullName: mrz.fullName,
        idType: 'passport',
        idNumber: mrz.documentNumber,
        dateOfBirth: mrz.dateOfBirth,
        expiryDate: mrz.expiryDate,
        nationality: mrz.nationality,
        sex: mrz.sex,
      },
    });
    expect(reqRes.status).toBe(201);
    expect(reqRes.body.source).toBe('door_request');
    const doorInvId = reqRes.body._id;

    // Engineering Lead cannot approve normal HR invitations, but CAN approve door_request for Engineering
    const approveDoor = await leadAgent.patch(`/api/invitations/${doorInvId}/decision`).send({
      action: 'approve',
      feedback: 'Send them up to 2nd Floor',
    });
    expect(approveDoor.status).toBe(200);
    expect(approveDoor.body.status).toBe('approved');
    expect(approveDoor.body.guests[0].passToken).toMatch(/^PASS-/);

    // Security verifies visitor is now WELCOME
    const verifyRes = await secAgent.post('/api/invitations/verify').send({
      idNumber: mrz.documentNumber,
    });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.clearance).toBe('WELCOME');
    expect(verifyRes.body.welcome).toBe(true);

    // Unregistered passport scannedProfile preserves scanned name/DOB/nationality instead of "Unknown"
    const unregVerify = await secAgent.post('/api/invitations/verify').send({
      idNumber: 'EP9998887',
      fullName: 'TIGIST KASSA GEBEYE',
      scannedProfile: {
        fullName: 'TIGIST KASSA GEBEYE',
        idType: 'passport',
        idNumber: 'EP9998887',
        dateOfBirth: '1995-03-14',
        nationality: 'ETH',
        expiryDate: '2031-03-14',
        sex: 'F',
      },
    });
    expect(unregVerify.status).toBe(200);
    expect(unregVerify.body.clearance).toBe('NOT_FOUND');
    expect(unregVerify.body.guest.fullName).toBe('TIGIST KASSA GEBEYE');
    expect(unregVerify.body.guest.idNumber).toBe('EP9998887');
    expect(unregVerify.body.guest.nationality).toBe('ETH');
  });

  it('supports Security Guard roster, expiring kiosk token switch, face-grid PIN login, and token revocation', async () => {
    const secAgent = await loginAs('+251900000004', 'sec12345');

    // Lead Security creates a guard profile with photo, ID, shift, notes & 4-digit PIN
    const guardRes = await secAgent.post('/api/guards').send({
      fullName: 'Abiyot Kebede',
      pin: '4321',
      badgeId: 'GRD-77',
      idType: 'fayda',
      idNumber: 'FIN-GUARD-77',
      phoneNumber: '+251911778899',
      shift: 'Night',
      notes: 'Main Gate Night Shift Supervisor',
      photoDataUrl: `data:image/webp;base64,${SAMPLE_WEBP_B64URL.replace(/-/g, '+').replace(/_/g, '/')}=`,
    });
    expect(guardRes.status).toBe(201);
    expect(guardRes.body.pinHash).toBeUndefined();
    const guardId = guardRes.body._id;

    // Kiosk is locked before terminal token is issued
    const lockedStatus = await request(app).get('/api/guards/kiosk/status');
    expect(lockedStatus.body.unlocked).toBe(false);

    // Lead Security switches device to Guard Kiosk (issues expiring token + signs out Lead Security)
    const switchRes = await secAgent.post('/api/guards/terminals/switch').send({
      label: 'Gate 1 Tablet',
      expiresInHours: 12,
    });
    expect(switchRes.status).toBe(200);
    expect(switchRes.body.unlocked).toBe(true);

    // Lead Security's Better Auth session is now signed out, while terminal cookie unlocks kiosk
    const meAfterSwitch = await secAgent.get('/api/me');
    expect(meAfterSwitch.status).toBe(401);
    const sessionAfterSwitch = await secAgent.get('/api/session');
    expect(sessionAfterSwitch.status).toBe(200);
    expect(sessionAfterSwitch.body.authenticated).toBe(false);

    const unlockedStatus = await secAgent.get('/api/guards/kiosk/status');
    expect(unlockedStatus.status).toBe(200);
    expect(unlockedStatus.body.unlocked).toBe(true);
    expect(unlockedStatus.body.guards.some((g) => g._id === guardId)).toBe(true);

    // Wrong PIN fails
    const badPin = await secAgent.post('/api/guards/kiosk/pin-login').send({
      guardId,
      pin: '0000',
    });
    expect(badPin.status).toBe(401);

    // Correct 4-digit PIN logs guard in with scoped gate permissions
    const goodPin = await secAgent.post('/api/guards/kiosk/pin-login').send({
      guardId,
      pin: '4321',
    });
    expect(goodPin.status).toBe(200);
    expect(goodPin.body.user.isGuardKioskSession).toBe(true);
    expect(goodPin.body.permissions.gate).toContain('verify');

    const kioskSession = await secAgent.get('/api/session');
    expect(kioskSession.status).toBe(200);
    expect(kioskSession.body.authenticated).toBe(true);
    expect(kioskSession.body.user.isGuardKioskSession).toBe(true);

    // Guard can verify visitors, but CANNOT access admin routes
    const gateAccess = await secAgent.get('/api/departments');
    expect(gateAccess.status).toBe(200);
    const adminBlocked = await secAgent.get('/api/admin/users');
    expect(adminBlocked.status).toBe(403);

    // Lock guard session back to kiosk
    await secAgent.post('/api/guards/kiosk/lock');
    const meAfterLock = await secAgent.get('/api/me');
    expect(meAfterLock.status).toBe(401);
  });

  it('handles Telegram bot /start, PASS-XXXXXX stay check, phone contact lookup, and authorized door approval callbacks', async () => {
    const sentMessages = [];
    const mockFetch = async (_url, opts) => {
      sentMessages.push(JSON.parse(opts.body));
      return { ok: true, json: async () => ({ ok: true, result: { message_id: 1 } }) };
    };

    // Create an approved guest with phone +251955443322 and a pending door_request for Engineering
    const leadAgent = await loginAs('+251900000002', 'lead1234');
    const gateAgent = await loginAs('+251900000003', 'gate1234');
    await Department.findByIdAndUpdate(engDept._id, { botChatId: '-100999888' });

    const inv = await leadAgent.post('/api/invitations').send({
      purpose: 'Telegram Pass Test',
      scheduledDate: new Date().toISOString(),
      guests: [{ fullName: 'Meron Tilahun', phoneNumber: '+251955443322' }],
    });
    const approvedInv = await gateAgent.patch(`/api/invitations/${inv.body._id}/decision`).send({
      action: 'approve',
    });
    const passToken = approvedInv.body.guests[0].passToken;

    // 1. /start PASS-XXXXXX returns green VALID STAY card
    await handleTelegramUpdate(
      { message: { chat: { id: 777001 }, text: `/start ${passToken}` } },
      { token: 'test-token', cfg: { telegramBotUsername: 'GbiGateBot' }, fetchImpl: mockFetch }
    );
    expect(sentMessages.at(-1).text).toContain('🟢');
    expect(sentMessages.at(-1).text).toContain(passToken);

    // 2. Shared phone contact finds the guest's pass
    await handleTelegramUpdate(
      { message: { chat: { id: 777002 }, contact: { phone_number: '+251955443322' } } },
      { token: 'test-token', cfg: { telegramBotUsername: 'GbiGateBot' }, fetchImpl: mockFetch }
    );
    expect(sentMessages.at(-1).text).toContain('Meron Tilahun');
    expect(sentMessages.at(-1).text).toContain(passToken);

    // 2b. Flexible text lookup by name or local phone finds the same pass
    await handleTelegramUpdate(
      { message: { chat: { id: 777003 }, text: 'Meron Tilahun' } },
      { token: 'test-token', cfg: { telegramBotUsername: 'GbiGateBot' }, fetchImpl: mockFetch }
    );
    expect(sentMessages.at(-1).text).toContain(passToken);

    await handleTelegramUpdate(
      { message: { chat: { id: 777004 }, text: '0955443322' } },
      { token: 'test-token', cfg: { telegramBotUsername: 'GbiGateBot' }, fetchImpl: mockFetch }
    );
    expect(sentMessages.at(-1).text).toContain(passToken);

    // 3. Door request approved via authorized Telegram chat callback
    const secAgent = await loginAs('+251900000004', 'sec12345');
    const doorReq = await secAgent.post('/api/invitations/door-request').send({
      departmentId: String(engDept._id),
      purpose: 'Urgent Telegram Callback Test',
      guest: { fullName: 'Kebede Desta', phoneNumber: '+251944332211' },
    });

    // Unauthorized chat blocked
    const unauth = await handleTelegramUpdate(
      {
        callback_query: {
          id: 'cq-1',
          from: { id: 1, first_name: 'Stranger' },
          message: { chat: { id: 999999 } },
          data: `door_approve:${doorReq.body._id}`,
        },
      },
      { token: 'test-token', cfg: { telegramDefaultChatId: '-100111' }, fetchImpl: mockFetch }
    );
    expect(unauth.unauthorized).toBe(true);

    // Authorized department chat approves
    const authCb = await handleTelegramUpdate(
      {
        callback_query: {
          id: 'cq-2',
          from: { id: 2, first_name: 'EngLead' },
          message: { chat: { id: -100999888 } },
          data: `door_approve:${doorReq.body._id}`,
        },
      },
      { token: 'test-token', cfg: { telegramDefaultChatId: '-100111' }, fetchImpl: mockFetch }
    );
    expect(authCb.action).toBe('approve');
    const updatedDoor = await Invitation.findById(doorReq.body._id).lean();
    expect(updatedDoor.status).toBe('approved');
  });
});

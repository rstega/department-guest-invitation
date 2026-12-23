const express = require('express');
const { z } = require('zod');
const Department = require('../models/Department');
const Role = require('../models/Role');
const NotificationLog = require('../models/NotificationLog');
const { requirePermission, requireAnyPermission } = require('../middleware/auth');
const {
  PERMISSION_CATALOG,
  SYSTEM_ROLE_DEFINITIONS,
  sanitizePermissionsInput,
  mapToPlainPermissions,
} = require('../rbac/permissions');
const {
  listStaffUsers,
  createStaffUser,
  updateStaffUser,
  deleteStaffUser,
} = require('../services/staffService');
const {
  getSanitizedBotConfig,
  updateBotConfig,
  dispatchBotNotification,
} = require('../services/botService');
const { syncTelegramBotIdentity, startTelegramPolling } = require('../services/telegramBotRunner');
const { recordAudit } = require('../services/auditService');
const { AppError } = require('../utils/errors');

const departmentSchema = z.object({
  name: z.string().trim().min(2, 'Department name is required').max(120),
  code: z.string().trim().max(12).optional().default(''),
  building: z.string().trim().max(80).optional().default(''),
  floor: z.string().trim().max(60).optional().default(''),
  botChatId: z.string().trim().max(80).optional().default(''),
});

const createUserSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  phoneNumber: z.string().trim().min(5, 'Phone number is required').max(32),
  email: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.string().trim().min(2).max(40),
  departmentId: z.string().trim().optional().nullable(),
});

const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phoneNumber: z.string().trim().min(5).max(32).optional(),
  email: z.string().trim().email('Invalid email address').optional().or(z.literal('')),
  password: z.string().min(8, 'New password must be at least 8 characters').max(128).optional().or(z.literal('')),
  role: z.string().trim().min(2).max(40).optional(),
  departmentId: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

const roleSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_-]{1,40}$/, 'Role slug must be lowercase letters, numbers, _ or -'),
  name: z.string().trim().min(2, 'Role name is required').max(60),
  description: z.string().trim().max(240).optional().default(''),
  permissions: z.record(z.string(), z.array(z.string())).default({}),
});

const botUpdateSchema = z.object({
  telegramEnabled: z.boolean().optional(),
  telegramBotToken: z.string().optional(),
  clearTelegramBotToken: z.boolean().optional(),
  telegramDefaultChatId: z.string().max(80).optional(),
  telegramPollingEnabled: z.boolean().optional(),
  webhookEnabled: z.boolean().optional(),
  webhookUrl: z.string().max(400).optional(),
  webhookSecret: z.string().optional(),
  clearWebhookSecret: z.boolean().optional(),
  notifyOnArrival: z.boolean().optional(),
  notifyOnDoorRequest: z.boolean().optional(),
  notifyOnInvitationCreated: z.boolean().optional(),
  notifyOnDecision: z.boolean().optional(),
  smsEnabled: z.boolean().optional(),
  smsProvider: z.enum(['webhook', 'afromessage', 'twilio']).optional(),
  smsApiUrl: z.string().max(400).optional(),
  smsApiKey: z.string().optional(),
  clearSmsApiKey: z.boolean().optional(),
  smsSenderId: z.string().max(32).optional(),
  notifyGuestSmsOnApproval: z.boolean().optional(),
  notifyGuestSmsOnCheckIn: z.boolean().optional(),
  notifyGuestTelegramOnCheckIn: z.boolean().optional(),
});

function createAdminRoutes({ getDb, getAuth, requireAuth }) {
  const router = express.Router();

  // Shared departments list for any staff who can read departments or request door entry
  router.get(
    '/departments',
    requireAuth,
    requireAnyPermission([
      ['department', 'read'],
      ['gate', 'request_entry'],
    ]),
    async (req, res, next) => {
      try {
        const departments = await Department.find({ isActive: true }).sort({ name: 1 }).lean();
        res.json(departments);
      } catch (err) {
        next(err);
      }
    }
  );

  // Departments CRUD
  router.get('/admin/departments', requireAuth, requirePermission('department', 'read'), async (req, res, next) => {
    try {
      const departments = await Department.find().sort({ name: 1 }).lean();
      res.json(departments);
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/departments', requireAuth, requirePermission('department', 'create'), async (req, res, next) => {
    try {
      const data = departmentSchema.parse(req.body);
      const derivedCode = (data.code || data.name.replace(/[^a-zA-Z]/g, '').slice(0, 4) || 'DEPT').toUpperCase();
      const department = await Department.create({
        name: data.name,
        code: derivedCode,
        building: data.building,
        floor: data.floor,
        botChatId: data.botChatId,
        isActive: true,
      });
      await recordAudit({
        user: req.user,
        action: 'department_created',
        details: `Created department ${department.name} (${department.code})`,
      });
      res.status(201).json(department);
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/departments/:id', requireAuth, requirePermission('department', 'update'), async (req, res, next) => {
    try {
      const data = departmentSchema.partial().parse(req.body);
      const department = await Department.findById(req.params.id);
      if (!department) {
        throw new AppError({ statusCode: 404, code: 'NOT_FOUND', message: 'Department not found' });
      }
      if (data.name) department.name = data.name;
      if (data.code) department.code = data.code.toUpperCase();
      if (data.building !== undefined) department.building = data.building;
      if (data.floor !== undefined) department.floor = data.floor;
      if (data.botChatId !== undefined) department.botChatId = data.botChatId;
      await department.save();
      await recordAudit({
        user: req.user,
        action: 'department_updated',
        details: `Updated department ${department.name} (${department.code})`,
      });
      res.json(department);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/admin/departments/:id', requireAuth, requirePermission('department', 'delete'), async (req, res, next) => {
    try {
      const db = getDb();
      const assigned = await db.collection('user').findOne({ departmentId: String(req.params.id) });
      if (assigned) {
        throw new AppError({
          statusCode: 400,
          code: 'DEPARTMENT_IN_USE',
          message: `Cannot delete: ${assigned.name} is still assigned to this department. Reassign or delete that staff account first.`,
        });
      }
      const deleted = await Department.findByIdAndDelete(req.params.id);
      if (!deleted) {
        throw new AppError({ statusCode: 404, code: 'NOT_FOUND', message: 'Department not found' });
      }
      await recordAudit({
        user: req.user,
        action: 'department_deleted',
        details: `Deleted department ${deleted.name} (${deleted.code})`,
      });
      res.json({ message: `Deleted department: ${deleted.name} (${deleted.code})` });
    } catch (err) {
      next(err);
    }
  });

  // Staff Users CRUD
  router.get('/admin/users', requireAuth, requirePermission('user', 'read'), async (req, res, next) => {
    try {
      const users = await listStaffUsers(getDb());
      res.json(users);
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/users', requireAuth, requirePermission('user', 'create'), async (req, res, next) => {
    try {
      const data = createUserSchema.parse(req.body);
      const created = await createStaffUser(getDb(), getAuth(), data);
      await recordAudit({
        user: req.user,
        action: 'staff_created',
        details: `Created staff account ${created.fullName} with role ${created.role}`,
      });
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/users/:id', requireAuth, requirePermission('user', 'update'), async (req, res, next) => {
    try {
      const data = updateUserSchema.parse(req.body);
      const updated = await updateStaffUser(getDb(), getAuth(), req.params.id, data);
      await recordAudit({
        user: req.user,
        action: 'staff_updated',
        details: `Updated staff account ${updated.fullName} (role: ${updated.role})`,
      });
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.delete('/admin/users/:id', requireAuth, requirePermission('user', 'delete'), async (req, res, next) => {
    try {
      const deletedName = await deleteStaffUser(getDb(), req.params.id, req.user.id);
      await recordAudit({
        user: req.user,
        action: 'staff_deleted',
        details: `Deleted staff account ${deletedName}`,
      });
      res.json({ message: `Deleted user: ${deletedName}` });
    } catch (err) {
      next(err);
    }
  });

  // RBAC Roles & Permission Catalog
  router.get('/admin/roles', requireAuth, requirePermission('role', 'read'), async (req, res, next) => {
    try {
      const dbRoles = await Role.find().sort({ isSystem: -1, name: 1 }).lean();
      const bySlug = new Map(
        dbRoles.map((r) => [
          r.slug,
          {
            _id: String(r._id),
            slug: r.slug,
            name: r.name,
            description: r.description,
            permissions: mapToPlainPermissions(r.permissions),
            isSystem: Boolean(r.isSystem),
          },
        ])
      );

      for (const [slug, def] of Object.entries(SYSTEM_ROLE_DEFINITIONS)) {
        if (!bySlug.has(slug)) {
          bySlug.set(slug, {
            slug,
            name: def.name,
            description: def.description,
            permissions: def.permissions,
            isSystem: true,
          });
        }
      }

      res.json({
        catalog: PERMISSION_CATALOG,
        roles: Array.from(bySlug.values()),
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/roles', requireAuth, requirePermission('role', 'create'), async (req, res, next) => {
    try {
      const data = roleSchema.parse(req.body);
      const cleanPerms = sanitizePermissionsInput(data.permissions);
      const existing = await Role.findOne({ slug: data.slug }).lean();
      if (existing || SYSTEM_ROLE_DEFINITIONS[data.slug]) {
        throw new AppError({
          statusCode: 409,
          code: 'ROLE_EXISTS',
          message: `Role "${data.slug}" already exists.`,
        });
      }
      const created = await Role.create({
        slug: data.slug,
        name: data.name,
        description: data.description,
        permissions: cleanPerms,
        isSystem: false,
      });
      await recordAudit({
        user: req.user,
        action: 'role_created',
        details: `Created custom RBAC role ${created.name} (${created.slug})`,
      });
      res.status(201).json({
        _id: String(created._id),
        slug: created.slug,
        name: created.name,
        description: created.description,
        permissions: mapToPlainPermissions(created.permissions),
        isSystem: false,
      });
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/roles/:slug', requireAuth, requirePermission('role', 'update'), async (req, res, next) => {
    try {
      const slug = String(req.params.slug || '').trim().toLowerCase();
      const body = roleSchema.omit({ slug: true }).partial().parse(req.body);
      const cleanPerms = body.permissions ? sanitizePermissionsInput(body.permissions) : undefined;

      if (slug === 'admin') {
        throw new AppError({
          statusCode: 400,
          code: 'ADMIN_ROLE_LOCKED',
          message: 'The System Admin role permissions cannot be restricted.',
        });
      }

      let roleDoc = await Role.findOne({ slug });
      const sysDef = SYSTEM_ROLE_DEFINITIONS[slug];
      if (!roleDoc && sysDef) {
        roleDoc = new Role({
          slug,
          name: sysDef.name,
          description: sysDef.description,
          permissions: sysDef.permissions,
          isSystem: true,
        });
      }
      if (!roleDoc) {
        throw new AppError({ statusCode: 404, code: 'ROLE_NOT_FOUND', message: 'Role not found' });
      }

      if (body.name) roleDoc.name = body.name;
      if (body.description !== undefined) roleDoc.description = body.description;
      if (cleanPerms) roleDoc.permissions = cleanPerms;
      await roleDoc.save();

      await recordAudit({
        user: req.user,
        action: 'role_updated',
        details: `Updated RBAC permissions for role ${roleDoc.name} (${roleDoc.slug})`,
      });

      res.json({
        _id: String(roleDoc._id),
        slug: roleDoc.slug,
        name: roleDoc.name,
        description: roleDoc.description,
        permissions: mapToPlainPermissions(roleDoc.permissions),
        isSystem: roleDoc.isSystem,
      });
    } catch (err) {
      next(err);
    }
  });

  router.delete('/admin/roles/:slug', requireAuth, requirePermission('role', 'delete'), async (req, res, next) => {
    try {
      const slug = String(req.params.slug || '').trim().toLowerCase();
      if (SYSTEM_ROLE_DEFINITIONS[slug]) {
        throw new AppError({
          statusCode: 400,
          code: 'SYSTEM_ROLE_PROTECTED',
          message: 'Built-in system roles cannot be deleted.',
        });
      }
      const inUse = await getDb().collection('user').findOne({ $or: [{ customRole: slug }, { role: slug }] });
      if (inUse) {
        throw new AppError({
          statusCode: 400,
          code: 'ROLE_IN_USE',
          message: `Cannot delete role "${slug}": assigned to ${inUse.name}. Reassign them first.`,
        });
      }
      const deleted = await Role.findOneAndDelete({ slug });
      if (!deleted) {
        throw new AppError({ statusCode: 404, code: 'ROLE_NOT_FOUND', message: 'Role not found' });
      }
      await recordAudit({
        user: req.user,
        action: 'role_deleted',
        details: `Deleted custom RBAC role ${deleted.name} (${deleted.slug})`,
      });
      res.json({ message: `Deleted role: ${deleted.name}` });
    } catch (err) {
      next(err);
    }
  });

  // Bot Integration Configuration & Delivery Logs
  router.get('/admin/bot', requireAuth, requirePermission('bot', 'read'), async (req, res, next) => {
    try {
      const [config, logs] = await Promise.all([
        getSanitizedBotConfig(),
        NotificationLog.find().sort({ createdAt: -1 }).limit(30).lean(),
      ]);
      res.json({ config, logs });
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/bot', requireAuth, requirePermission('bot', 'configure'), async (req, res, next) => {
    try {
      const updates = botUpdateSchema.parse(req.body);
      let config = await updateBotConfig(updates);
      if (updates.telegramBotToken && updates.telegramBotToken.trim()) {
        await syncTelegramBotIdentity(updates.telegramBotToken.trim());
        config = await getSanitizedBotConfig();
      }
      void startTelegramPolling();
      await recordAudit({
        user: req.user,
        action: 'bot_configured',
        details: `Updated bot settings (Telegram: ${config.telegramEnabled ? 'ON' : 'OFF'}, Webhook: ${config.webhookEnabled ? 'ON' : 'OFF'})`,
      });
      res.json({ config });
    } catch (err) {
      next(err);
    }
  });

  router.post('/admin/bot/test', requireAuth, requirePermission('bot', 'test'), async (req, res, next) => {
    try {
      const departmentId = req.body?.departmentId || null;
      const department = departmentId ? await Department.findById(departmentId).lean() : null;
      const result = await dispatchBotNotification({
        event: 'test',
        department,
        actor: req.user,
        guests: [{ fullName: 'Test Visitor (Fayda Verified)', idType: 'fayda', idNumber: 'FIN-TEST-001' }],
        note: 'Bot integration test notification from GBI Visitor Access Portal.',
        force: true,
      });
      res.json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createAdminRoutes };

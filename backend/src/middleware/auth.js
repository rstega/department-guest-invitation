const { fromNodeHeaders } = require('better-auth/node');
const Department = require('../models/Department');
const Role = require('../models/Role');
const SecurityGuard = require('../models/SecurityGuard');
const GateTerminalToken = require('../models/GateTerminalToken');
const { parseCookies, verifyKioskSession } = require('../utils/crypto');
const {
  SYSTEM_ROLE_DEFINITIONS,
  mapToPlainPermissions,
  hasPermissionInMatrix,
} = require('../rbac/permissions');

const KIOSK_GUARD_PERMISSIONS = {
  department: ['read'],
  invitation: ['read_all'],
  gate: ['verify', 'checkin', 'request_entry'],
  history: ['read_all'],
};

async function resolveUserPermissions(roleSlug) {
  const slug = String(roleSlug || 'user').toLowerCase();
  const dbRole = await Role.findOne({ slug }).lean();
  if (dbRole?.permissions) {
    return {
      roleSlug: slug,
      roleName: dbRole.name,
      permissions: mapToPlainPermissions(dbRole.permissions),
    };
  }
  const sys = SYSTEM_ROLE_DEFINITIONS[slug];
  if (sys) {
    return {
      roleSlug: slug,
      roleName: sys.name,
      permissions: sys.permissions,
    };
  }
  return {
    roleSlug: slug,
    roleName: slug,
    permissions: {},
  };
}

/**
 * Hydrate req.user & req.permissions from Better Auth session OR active Gate Guard Kiosk session.
 */
function createAuthMiddleware(getAuth) {
  return async function requireAuth(req, res, next) {
    try {
      const auth = getAuth();
      const sessionData = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (sessionData?.user) {
        const rawUser = sessionData.user;
        if (rawUser.banned || rawUser.isActive === false) {
          return res.status(403).json({
            code: 'ACCOUNT_DISABLED',
            message: 'Your staff account has been deactivated.',
          });
        }

        const effectiveRole = rawUser.customRole || rawUser.role || 'user';
        const { roleSlug, roleName, permissions } = await resolveUserPermissions(effectiveRole);

        let department = null;
        if (rawUser.departmentId) {
          department = await Department.findById(rawUser.departmentId)
            .select('name code building floor botChatId')
            .lean()
            .catch(() => null);
        }

        req.authSession = sessionData.session;
        req.user = {
          id: rawUser.id,
          _id: rawUser.id,
          name: rawUser.name,
          fullName: rawUser.name,
          email: rawUser.email,
          username: rawUser.username || rawUser.phoneNumber || rawUser.email,
          phoneNumber: rawUser.phoneNumber || rawUser.username || '',
          role: roleSlug,
          roleName,
          departmentId: department,
          isActive: rawUser.isActive !== false,
          isGuardKioskSession: false,
        };
        req.permissions = permissions;
        return next();
      }

      // Fall back to active Gate Guard PIN Kiosk session cookie
      const cookies = parseCookies(req.headers.cookie);
      const guardPayload = verifyKioskSession(cookies.gbi_guard_session);
      if (guardPayload?.guardId && guardPayload?.terminalId) {
        const [guard, terminal] = await Promise.all([
          SecurityGuard.findById(guardPayload.guardId).lean(),
          GateTerminalToken.findById(guardPayload.terminalId).lean(),
        ]);
        const terminalValid =
          terminal && !terminal.revokedAt && new Date(terminal.expiresAt).getTime() > Date.now();
        if (guard && guard.isActive && terminalValid) {
          req.user = {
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
          };
          req.permissions = KIOSK_GUARD_PERMISSIONS;
          return next();
        }
      }

      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Authentication required. Please sign in.',
      });
    } catch {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Invalid or expired session. Please sign in again.',
      });
    }
  };
}

function requirePermission(resource, action) {
  return (req, res, next) => {
    if (!req.user || !req.permissions) {
      return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
    }
    if (req.user.role === 'admin' || hasPermissionInMatrix(req.permissions, resource, action)) {
      return next();
    }
    return res.status(403).json({
      code: 'FORBIDDEN',
      message: `Missing permission: ${resource}:${action}`,
    });
  };
}

function requireAnyPermission(checks) {
  return (req, res, next) => {
    if (!req.user || !req.permissions) {
      return res.status(401).json({ code: 'UNAUTHORIZED', message: 'Authentication required' });
    }
    if (req.user.role === 'admin') return next();
    const ok = checks.some(([resource, action]) =>
      hasPermissionInMatrix(req.permissions, resource, action)
    );
    if (ok) return next();
    return res.status(403).json({
      code: 'FORBIDDEN',
      message: 'You do not have permission to perform this action.',
    });
  };
}

module.exports = {
  KIOSK_GUARD_PERMISSIONS,
  resolveUserPermissions,
  createAuthMiddleware,
  requirePermission,
  requireAnyPermission,
};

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
 * Resolve the current Better Auth or Gate Guard Kiosk session without sending a response.
 * Never throws: logs unexpected errors and returns `{ status: 'error' }`.
 */
async function resolveSession(req, getAuth) {
  try {
    const auth = getAuth();
    const sessionData = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (sessionData?.user) {
      const rawUser = sessionData.user;
      if (rawUser.banned || rawUser.isActive === false) {
        return { status: 'disabled' };
      }

      const effectiveRole = rawUser.customRole || rawUser.role || 'user';
      const { roleSlug, roleName, permissions } = await resolveUserPermissions(effectiveRole);

      let department = null;
      if (rawUser.departmentId) {
        department = await Department.findById(rawUser.departmentId)
          .select('name code building floor botChatId')
          .lean()
          .catch((err) => {
            console.error('[Auth] Failed to populate user department', {
              departmentId: String(rawUser.departmentId),
              message: err?.message,
            });
            return null;
          });
      }

      return {
        status: 'authenticated',
        authSession: sessionData.session,
        user: {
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
        },
        permissions,
      };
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
        return {
          status: 'authenticated',
          authSession: null,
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
        };
      }
    }

    return { status: 'unauthenticated' };
  } catch (err) {
    console.error('[Auth] Session resolution failed', {
      method: req.method,
      path: req.originalUrl,
      message: err?.message,
    });
    return { status: 'error' };
  }
}

/**
 * Hydrate req.user & req.permissions from Better Auth session OR active Gate Guard Kiosk session.
 */
function createAuthMiddleware(getAuth) {
  return async function requireAuth(req, res, next) {
    const result = await resolveSession(req, getAuth);

    if (result.status === 'authenticated') {
      req.authSession = result.authSession;
      req.user = result.user;
      req.permissions = result.permissions;
      return next();
    }

    if (result.status === 'disabled') {
      return res.status(403).json({
        code: 'ACCOUNT_DISABLED',
        message: 'Your staff account has been deactivated.',
      });
    }

    if (result.status === 'error') {
      return res.status(401).json({
        code: 'UNAUTHORIZED',
        message: 'Invalid or expired session. Please sign in again.',
      });
    }

    return res.status(401).json({
      code: 'UNAUTHORIZED',
      message: 'Authentication required. Please sign in.',
    });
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
  resolveSession,
  createAuthMiddleware,
  requirePermission,
  requireAnyPermission,
};

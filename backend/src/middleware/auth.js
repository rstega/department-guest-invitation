const { fromNodeHeaders } = require('better-auth/node');
const Department = require('../models/Department');
const Role = require('../models/Role');
const {
  SYSTEM_ROLE_DEFINITIONS,
  mapToPlainPermissions,
  hasPermissionInMatrix,
} = require('../rbac/permissions');

/**
 * Resolve effective permissions for a user from:
 * 1) MongoDB Role collection (allows live Admin customization & custom roles)
 * 2) Built-in SYSTEM_ROLE_DEFINITIONS fallback
 */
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
 * Hydrate req.user, req.session, and req.permissions from Better Auth's httpOnly session cookie.
 */
function createAuthMiddleware(getAuth) {
  return async function requireAuth(req, res, next) {
    try {
      const auth = getAuth();
      const sessionData = await auth.api.getSession({
        headers: fromNodeHeaders(req.headers),
      });

      if (!sessionData?.user) {
        return res.status(401).json({
          code: 'UNAUTHORIZED',
          message: 'Authentication required. Please sign in.',
        });
      }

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
      };
      req.permissions = permissions;
      next();
    } catch (err) {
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
  resolveUserPermissions,
  createAuthMiddleware,
  requirePermission,
  requireAnyPermission,
};

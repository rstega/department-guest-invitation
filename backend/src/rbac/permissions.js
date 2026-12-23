const { createAccessControl } = require('better-auth/plugins/access');
const { defaultStatements, adminAc, userAc } = require('better-auth/plugins/admin/access');

/**
 * Single RBAC permission catalog — drives Better Auth's admin access control
 * AND custom dynamic roles stored in MongoDB, plus the Admin RBAC Builder UI.
 */
const PERMISSION_CATALOG = {
  department: {
    label: 'Departments',
    actions: {
      create: 'Create departments',
      read: 'View departments',
      update: 'Edit departments & bot chat IDs',
      delete: 'Delete departments',
    },
  },
  user: {
    label: 'Staff & Accounts',
    actions: {
      create: 'Create staff accounts',
      read: 'View staff directory',
      update: 'Edit staff profiles & departments',
      delete: 'Delete staff accounts',
      'set-role': 'Assign roles to staff',
      ban: 'Deactivate / activate staff',
      list: 'List staff via Better Auth admin',
      'set-password': 'Reset staff passwords',
    },
  },
  role: {
    label: 'RBAC Roles',
    actions: {
      create: 'Create custom roles',
      read: 'View roles & permission matrix',
      update: 'Edit role permissions',
      delete: 'Delete custom roles',
    },
  },
  invitation: {
    label: 'Invitations & Approvals',
    actions: {
      create: 'Create invitations for own department',
      read_own: 'View own department invitations',
      read_all: 'View invitations across all departments',
      update_own: 'Edit & resubmit sent-back invitations',
      approve: 'Approve invitations & issue pass codes',
      send_back: 'Send invitations back with notes',
      reject: 'Reject / deny entry requests',
    },
  },
  gate: {
    label: 'Door / Security Desk',
    actions: {
      verify: 'Scan Fayda QR / Passport MRZ & check visitor clearance',
      checkin: 'Check visitors into premise',
      request_entry: 'Submit door entry requests to a department',
    },
  },
  history: {
    label: 'History & Audit Logs',
    actions: {
      read_own: 'View visit history for own department',
      read_all: 'View visit history & audit logs across all departments',
    },
  },
  bot: {
    label: 'Bot Integration',
    actions: {
      read: 'View bot settings & delivery logs',
      configure: 'Update Telegram / Webhook bot settings',
      test: 'Send test bot notifications',
    },
  },
  guard_roster: {
    label: 'Security Guard Roster',
    actions: {
      create: 'Register new security guards & PINs',
      read: 'View guard profiles, IDs & photos',
      update: 'Edit guard details & reset PINs',
      delete: 'Remove guard profiles',
    },
  },
  guard_kiosk: {
    label: 'Gate Guard Kiosk',
    actions: {
      manage_token: 'Issue expiring kiosk tokens & lock terminal to guard PIN screen',
    },
  },
};

const statement = {
  ...defaultStatements,
  department: ['create', 'read', 'update', 'delete'],
  user: [...defaultStatements.user, 'create', 'read', 'update', 'delete', 'set-role', 'ban', 'list', 'set-password'],
  role: ['create', 'read', 'update', 'delete'],
  invitation: ['create', 'read_own', 'read_all', 'update_own', 'approve', 'send_back', 'reject'],
  gate: ['verify', 'checkin', 'request_entry'],
  history: ['read_own', 'read_all'],
  bot: ['read', 'configure', 'test'],
  guard_roster: ['create', 'read', 'update', 'delete'],
  guard_kiosk: ['manage_token'],
};

const ac = createAccessControl(statement);

const SYSTEM_ROLE_DEFINITIONS = {
  admin: {
    name: 'System Admin',
    description: 'Full access to departments, staff accounts, RBAC roles, guard roster, bot settings, and all logs.',
    permissions: {
      department: ['create', 'read', 'update', 'delete'],
      user: ['create', 'read', 'update', 'delete', 'set-role', 'ban', 'list', 'set-password'],
      role: ['create', 'read', 'update', 'delete'],
      invitation: ['create', 'read_own', 'read_all', 'update_own', 'approve', 'send_back', 'reject'],
      gate: ['verify', 'checkin', 'request_entry'],
      history: ['read_own', 'read_all'],
      bot: ['read', 'configure', 'test'],
      guard_roster: ['create', 'read', 'update', 'delete'],
      guard_kiosk: ['manage_token'],
    },
  },
  department_lead: {
    name: 'Department Lead',
    description: 'Creates and manages invitations for their assigned department, approves door entry requests, and reviews own department history.',
    permissions: {
      department: ['read'],
      invitation: ['create', 'read_own', 'update_own', 'approve', 'reject'],
      history: ['read_own'],
    },
  },
  gatekeeper: {
    name: 'Gatekeeper / Reception',
    description: 'Reviews invitations across all departments, verifies Fayda/Passport IDs, checks guests in, and submits door entry requests.',
    permissions: {
      department: ['read'],
      invitation: ['read_all', 'approve', 'send_back', 'reject'],
      gate: ['verify', 'checkin', 'request_entry'],
      history: ['read_all'],
      guard_roster: ['read'],
      guard_kiosk: ['manage_token'],
    },
  },
  security: {
    name: 'Lead Security Officer',
    description: 'Verifies visitor IDs, requests entry to departments, manages the Security Guard roster & PINs, and unlocks Gate Kiosk terminals.',
    permissions: {
      department: ['read'],
      invitation: ['read_all'],
      gate: ['verify', 'checkin', 'request_entry'],
      history: ['read_all'],
      guard_roster: ['create', 'read', 'update', 'delete'],
      guard_kiosk: ['manage_token'],
    },
  },
  user: {
    name: 'Basic Staff',
    description: 'Minimal read-only staff baseline role.',
    permissions: {
      department: ['read'],
    },
  },
};

const betterAuthRoles = {
  admin: ac.newRole({
    ...adminAc.statements,
    ...SYSTEM_ROLE_DEFINITIONS.admin.permissions,
    user: [...adminAc.statements.user, 'create', 'read', 'update', 'delete', 'set-role', 'ban', 'list', 'set-password'],
  }),
  user: ac.newRole({
    ...userAc.statements,
    ...SYSTEM_ROLE_DEFINITIONS.user.permissions,
  }),
  department_lead: ac.newRole({
    ...userAc.statements,
    ...SYSTEM_ROLE_DEFINITIONS.department_lead.permissions,
  }),
  gatekeeper: ac.newRole({
    ...userAc.statements,
    ...SYSTEM_ROLE_DEFINITIONS.gatekeeper.permissions,
  }),
  security: ac.newRole({
    ...userAc.statements,
    ...SYSTEM_ROLE_DEFINITIONS.security.permissions,
  }),
};

function sanitizePermissionsInput(input) {
  const clean = {};
  if (!input || typeof input !== 'object') return clean;
  for (const [resource, def] of Object.entries(PERMISSION_CATALOG)) {
    const allowed = Object.keys(def.actions);
    const rawList = Array.isArray(input[resource]) ? input[resource] : [];
    const filtered = Array.from(new Set(rawList.filter((a) => allowed.includes(a))));
    if (filtered.length > 0) {
      clean[resource] = filtered;
    }
  }
  return clean;
}

function mapToPlainPermissions(permField) {
  if (!permField) return {};
  if (permField instanceof Map) {
    return Object.fromEntries(permField.entries());
  }
  return { ...permField };
}

function hasPermissionInMatrix(permissions, resource, action) {
  if (!permissions || typeof permissions !== 'object') return false;
  const actions = permissions[resource];
  return Array.isArray(actions) && actions.includes(action);
}

module.exports = {
  PERMISSION_CATALOG,
  statement,
  ac,
  SYSTEM_ROLE_DEFINITIONS,
  betterAuthRoles,
  sanitizePermissionsInput,
  mapToPlainPermissions,
  hasPermissionInMatrix,
};

const { ObjectId } = require('mongodb');
const Department = require('../models/Department');
const Role = require('../models/Role');
const { SYSTEM_ROLE_DEFINITIONS } = require('../rbac/permissions');
const { AppError } = require('../utils/errors');

function normalizePhone(raw) {
  return String(raw || '').trim().replace(/\s+/g, '');
}

function deriveStaffEmail(phoneNumber, email) {
  if (email && String(email).trim()) {
    return String(email).trim().toLowerCase();
  }
  const slug = normalizePhone(phoneNumber).replace(/[^a-zA-Z0-9]/g, '') || 'staff';
  return `${slug}@staff.gbi.local`;
}

function buildUserIdFilter(id) {
  const filters = [{ id: String(id) }];
  if (ObjectId.isValid(id)) {
    filters.push({ _id: new ObjectId(id) });
  }
  return { $or: filters };
}

function serializeUserDoc(doc, deptMap, roleMap) {
  const id = doc.id || String(doc._id);
  const roleSlug = doc.customRole || doc.role || 'user';
  const dept = doc.departmentId ? deptMap.get(String(doc.departmentId)) || null : null;
  const roleInfo = roleMap.get(roleSlug) || SYSTEM_ROLE_DEFINITIONS[roleSlug] || null;
  return {
    _id: id,
    id,
    fullName: doc.name,
    name: doc.name,
    email: doc.email,
    phoneNumber: doc.phoneNumber || doc.username || '',
    username: doc.username || '',
    role: roleSlug,
    roleName: roleInfo?.name || roleSlug,
    departmentId: dept,
    isActive: doc.isActive !== false && !doc.banned,
    createdAt: doc.createdAt,
  };
}

async function listStaffUsers(db) {
  const [users, depts, roles] = await Promise.all([
    db.collection('user').find({}).sort({ createdAt: -1 }).toArray(),
    Department.find().select('name code building floor botChatId').lean(),
    Role.find().select('slug name').lean(),
  ]);

  const deptMap = new Map(depts.map((d) => [String(d._id), d]));
  const roleMap = new Map(roles.map((r) => [r.slug, r]));
  return users.map((u) => serializeUserDoc(u, deptMap, roleMap));
}

async function ensureRoleExists(roleSlug) {
  const slug = String(roleSlug || '').trim().toLowerCase();
  if (!slug) throw new AppError({ statusCode: 400, code: 'INVALID_ROLE', message: 'Role is required' });
  const dbRole = await Role.findOne({ slug }).lean();
  if (dbRole || SYSTEM_ROLE_DEFINITIONS[slug]) return slug;
  throw new AppError({ statusCode: 400, code: 'INVALID_ROLE', message: `Role "${slug}" does not exist` });
}

async function resolveDepartmentId(roleSlug, departmentId) {
  if (roleSlug === 'department_lead') {
    if (!departmentId) {
      throw new AppError({
        statusCode: 400,
        code: 'DEPARTMENT_REQUIRED',
        message: 'Department selection is required for Department Lead',
      });
    }
    const dept = await Department.findById(departmentId).lean();
    if (!dept) {
      throw new AppError({
        statusCode: 404,
        code: 'DEPARTMENT_NOT_FOUND',
        message: 'Selected department does not exist',
      });
    }
    return String(dept._id);
  }
  if (departmentId) {
    const dept = await Department.findById(departmentId).lean();
    return dept ? String(dept._id) : '';
  }
  return '';
}

function toBetterAuthBaseRole(roleSlug) {
  if (roleSlug === 'admin' || roleSlug === 'department_lead' || roleSlug === 'gatekeeper' || roleSlug === 'security') {
    return roleSlug;
  }
  return 'user';
}

async function createStaffUser(db, auth, { fullName, phoneNumber, email, password, role, departmentId }) {
  const cleanPhone = normalizePhone(phoneNumber);
  const cleanEmail = deriveStaffEmail(cleanPhone, email);
  const roleSlug = await ensureRoleExists(role);
  const resolvedDeptId = await resolveDepartmentId(roleSlug, departmentId);

  const existing = await db.collection('user').findOne({
    $or: [
      { email: cleanEmail },
      { username: cleanPhone.toLowerCase() },
      { phoneNumber: cleanPhone },
    ],
  });
  if (existing) {
    throw new AppError({
      statusCode: 409,
      code: 'USER_EXISTS',
      message: 'A staff account with that phone number or email already exists.',
    });
  }

  const created = await auth.api.signUpEmail({
    body: {
      name: fullName.trim(),
      email: cleanEmail,
      password,
      username: cleanPhone.toLowerCase(),
      displayUsername: cleanPhone,
      phoneNumber: cleanPhone,
      departmentId: resolvedDeptId,
      customRole: roleSlug,
      isActive: true,
    },
  });

  const userId = created?.user?.id;
  if (!userId) {
    throw new AppError({ statusCode: 500, code: 'CREATE_USER_FAILED', message: 'Failed to create staff account' });
  }

  await db.collection('user').updateOne(buildUserIdFilter(userId), {
    $set: {
      role: toBetterAuthBaseRole(roleSlug),
      customRole: roleSlug,
      phoneNumber: cleanPhone,
      username: cleanPhone.toLowerCase(),
      displayUsername: cleanPhone,
      departmentId: resolvedDeptId,
      isActive: true,
      emailVerified: true,
    },
  });

  const updated = await db.collection('user').findOne(buildUserIdFilter(userId));
  const depts = await Department.find().select('name code building floor botChatId').lean();
  const roles = await Role.find().select('slug name').lean();
  return serializeUserDoc(
    updated,
    new Map(depts.map((d) => [String(d._id), d])),
    new Map(roles.map((r) => [r.slug, r]))
  );
}

async function updateStaffUser(db, auth, userId, { fullName, phoneNumber, email, password, role, departmentId, isActive }) {
  const existing = await db.collection('user').findOne(buildUserIdFilter(userId));
  if (!existing) {
    throw new AppError({ statusCode: 404, code: 'USER_NOT_FOUND', message: 'Staff account not found' });
  }

  const targetRole = role ? await ensureRoleExists(role) : existing.customRole || existing.role || 'user';
  const nextDeptInput = departmentId !== undefined ? departmentId : existing.departmentId;
  const resolvedDeptId = await resolveDepartmentId(targetRole, nextDeptInput);

  const updates = {
    role: toBetterAuthBaseRole(targetRole),
    customRole: targetRole,
    departmentId: resolvedDeptId,
    updatedAt: new Date(),
  };

  if (fullName && fullName.trim()) {
    updates.name = fullName.trim();
  }
  if (phoneNumber && phoneNumber.trim()) {
    const cleanPhone = normalizePhone(phoneNumber);
    const conflict = await db.collection('user').findOne({
      _id: { $ne: existing._id },
      $or: [{ username: cleanPhone.toLowerCase() }, { phoneNumber: cleanPhone }],
    });
    if (conflict) {
      throw new AppError({ statusCode: 409, code: 'PHONE_IN_USE', message: 'Another account already uses that phone number.' });
    }
    updates.phoneNumber = cleanPhone;
    updates.username = cleanPhone.toLowerCase();
    updates.displayUsername = cleanPhone;
  }
  if (email && email.trim()) {
    const cleanEmail = email.trim().toLowerCase();
    const conflict = await db.collection('user').findOne({
      _id: { $ne: existing._id },
      email: cleanEmail,
    });
    if (conflict) {
      throw new AppError({ statusCode: 409, code: 'EMAIL_IN_USE', message: 'Another account already uses that email.' });
    }
    updates.email = cleanEmail;
  }
  if (typeof isActive === 'boolean') {
    updates.isActive = isActive;
    updates.banned = !isActive;
  }

  await db.collection('user').updateOne({ _id: existing._id }, { $set: updates });

  if (password && password.trim()) {
    const ctx = await auth.$context;
    const hashed = await ctx.password.hash(password.trim());
    const storedUserId = existing.id || String(existing._id);
    await db.collection('account').updateOne(
      {
        $or: [{ userId: storedUserId }, { userId: existing._id }],
        providerId: 'credential',
      },
      { $set: { password: hashed, updatedAt: new Date() } }
    );
  }

  const updated = await db.collection('user').findOne({ _id: existing._id });
  const depts = await Department.find().select('name code building floor botChatId').lean();
  const roles = await Role.find().select('slug name').lean();
  return serializeUserDoc(
    updated,
    new Map(depts.map((d) => [String(d._id), d])),
    new Map(roles.map((r) => [r.slug, r]))
  );
}

async function deleteStaffUser(db, userId, actorId) {
  const existing = await db.collection('user').findOne(buildUserIdFilter(userId));
  if (!existing) {
    throw new AppError({ statusCode: 404, code: 'USER_NOT_FOUND', message: 'Staff account not found' });
  }
  const targetId = existing.id || String(existing._id);
  if (String(targetId) === String(actorId)) {
    throw new AppError({ statusCode: 400, code: 'SELF_DELETE_BLOCKED', message: 'You cannot delete your own active account.' });
  }

  await Promise.all([
    db.collection('session').deleteMany({ $or: [{ userId: targetId }, { userId: existing._id }] }),
    db.collection('account').deleteMany({ $or: [{ userId: targetId }, { userId: existing._id }] }),
    db.collection('user').deleteOne({ _id: existing._id }),
  ]);

  return existing.name;
}

module.exports = {
  normalizePhone,
  deriveStaffEmail,
  listStaffUsers,
  createStaffUser,
  updateStaffUser,
  deleteStaffUser,
};

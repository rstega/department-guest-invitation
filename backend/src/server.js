require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const Department = require('./models/Department');
const User = require('./models/User');
const Invitation = require('./models/Invitation');
const GuestMember = require('./models/GuestMember');
const AuditLog = require('./models/AuditLog');
const authMiddleware = require('./middleware/auth');

const app = express();
app.use(cors());
app.use(express.json());

// Health checks
app.get('/', (req, res) => {
  res.json({ message: 'Department Guest & Group Invitation API running', health: '/api/health' });
});
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

// Helper: attach GuestMember list to one or more invitations
async function attachGuests(invitations) {
  const list = Array.isArray(invitations) ? invitations : [invitations];
  if (list.length === 0) return Array.isArray(invitations) ? [] : null;

  const ids = list.map((inv) => inv._id);
  const guests = await GuestMember.find({ invitation: { $in: ids } }).sort({ createdAt: 1 }).lean();

  const grouped = guests.reduce((acc, g) => {
    const key = String(g.invitation);
    acc[key] = acc[key] || [];
    acc[key].push(g);
    return acc;
  }, {});

  const enriched = list.map((inv) => ({
    ...inv,
    guests: grouped[String(inv._id)] || [],
  }));

  return Array.isArray(invitations) ? enriched : enriched[0];
}

// Helper: record audit event safely
async function recordAudit(invitationId, userId, action, details) {
  try {
    await AuditLog.create({
      invitation: invitationId,
      performedBy: userId || null,
      action,
      details,
    });
  } catch (err) {
    console.error('AuditLog write error:', err.message);
  }
}

// ==========================================
// AUTHENTICATION
// ==========================================
app.post('/api/auth/login', async (req, res) => {
  try {
    const { phoneNumber, password } = req.body;
    if (!phoneNumber || !password) {
      return res.status(400).json({ message: 'Phone number and password are required' });
    }

    const user = await User.findOne({ phoneNumber: String(phoneNumber).trim() })
      .populate('departmentId', 'name code building floor')
      .lean();

    if (!user || !user.isActive) {
      return res.status(401).json({ message: 'Invalid phone number or password' });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid phone number or password' });
    }

    const token = jwt.sign(
      { id: user._id, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: {
        _id: user._id,
        fullName: user.fullName,
        phoneNumber: user.phoneNumber,
        role: user.role,
        departmentId: user.departmentId,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ==========================================
// ADMIN ROUTES: Departments & Staff Users
// ==========================================
function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ message: 'Admin access required' });
  }
  next();
}

app.get('/api/admin/departments', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const departments = await Department.find().sort({ name: 1 }).lean();
    res.json(departments);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/departments', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { name, code, building, floor } = req.body;
    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Department name is required' });
    }

    const derivedCode = (code || name.trim().replace(/[^a-zA-Z]/g, '').slice(0, 4) || 'DEPT')
      .trim()
      .toUpperCase();

    const department = await Department.create({
      name: name.trim(),
      code: derivedCode,
      building: (building || '').trim(),
      floor: (floor || '').trim(),
      isActive: true,
    });

    res.status(201).json(department);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'A department with that name or code already exists' });
    }
    res.status(400).json({ message: err.message });
  }
});

app.put('/api/admin/departments/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { name, code, building, floor } = req.body;
    const department = await Department.findById(req.params.id);
    if (!department) {
      return res.status(404).json({ message: 'Department not found' });
    }

    if (name && name.trim()) department.name = name.trim();
    if (code && code.trim()) department.code = code.trim().toUpperCase();
    department.building = (building ?? department.building).trim();
    department.floor = (floor ?? department.floor).trim();

    await department.save();
    res.json(department);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Another department already uses that name or code' });
    }
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/departments/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const assignedUser = await User.findOne({ departmentId: req.params.id }).lean();
    if (assignedUser) {
      return res.status(400).json({
        message: `Cannot delete: ${assignedUser.fullName} is still assigned to this department. Reassign or delete that user first.`,
      });
    }

    const deleted = await Department.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'Department not found' });
    }

    res.json({ message: `Deleted department: ${deleted.name} (${deleted.code})` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.get('/api/admin/users', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const users = await User.find()
      .select('-passwordHash')
      .populate('departmentId', 'name code building floor')
      .sort({ createdAt: -1 })
      .lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

app.post('/api/admin/users', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { fullName, phoneNumber, password, role, departmentId } = req.body;
    if (!fullName || !phoneNumber || !password || !role) {
      return res.status(400).json({ message: 'Full name, phone number, password, and role are required' });
    }

    if (!['admin', 'department_lead', 'gatekeeper'].includes(role)) {
      return res.status(400).json({ message: 'Invalid user role' });
    }

    if (role === 'department_lead' && !departmentId) {
      return res.status(400).json({ message: 'Department selection is required for Department Lead' });
    }

    let resolvedDeptId = null;
    if (role === 'department_lead') {
      const dept = await Department.findById(departmentId).lean();
      if (!dept) {
        return res.status(404).json({ message: 'Selected department does not exist' });
      }
      resolvedDeptId = dept._id;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const created = await User.create({
      fullName: fullName.trim(),
      phoneNumber: phoneNumber.trim(),
      passwordHash,
      role,
      departmentId: resolvedDeptId,
      isActive: true,
    });

    const populatedUser = await User.findById(created._id)
      .select('-passwordHash')
      .populate('departmentId', 'name code building floor')
      .lean();

    res.status(201).json(populatedUser);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'A user with that phone number already exists' });
    }
    res.status(400).json({ message: err.message });
  }
});

app.put('/api/admin/users/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    const { fullName, phoneNumber, password, role, departmentId } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (fullName && fullName.trim()) user.fullName = fullName.trim();
    if (phoneNumber && phoneNumber.trim()) user.phoneNumber = phoneNumber.trim();

    if (role) {
      if (!['admin', 'department_lead', 'gatekeeper'].includes(role)) {
        return res.status(400).json({ message: 'Invalid user role' });
      }
      user.role = role;
    }

    if (user.role === 'department_lead') {
      if (!departmentId) {
        return res.status(400).json({ message: 'Department selection is required for Department Lead' });
      }
      const dept = await Department.findById(departmentId).lean();
      if (!dept) {
        return res.status(404).json({ message: 'Selected department does not exist' });
      }
      user.departmentId = dept._id;
    } else {
      user.departmentId = null;
    }

    if (password && password.trim()) {
      user.passwordHash = await bcrypt.hash(password.trim(), 10);
    }

    await user.save();

    const updated = await User.findById(user._id)
      .select('-passwordHash')
      .populate('departmentId', 'name code building floor')
      .lean();

    res.json(updated);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: 'Another user already uses that phone number' });
    }
    res.status(400).json({ message: err.message });
  }
});

app.delete('/api/admin/users/:id', authMiddleware, requireAdmin, async (req, res) => {
  try {
    if (String(req.user._id) === String(req.params.id)) {
      return res.status(400).json({ message: 'You cannot delete your own active Admin account' });
    }

    const deleted = await User.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ message: 'User not found' });
    }

    res.json({ message: `Deleted user: ${deleted.fullName}` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// ==========================================
// INVITATION & CHECK-IN WORKFLOW
// ==========================================

// 1. GET /api/invitations - Own department for department_lead; all departments for gatekeeper/admin
app.get('/api/invitations', authMiddleware, async (req, res) => {
  try {
    let filter = {};
    if (req.user.role === 'department_lead') {
      const deptId = req.user.departmentId?._id || req.user.departmentId;
      if (!deptId) return res.json([]);
      filter = { departmentId: deptId };
    }

    const invitations = await Invitation.find(filter)
      .populate('departmentId', 'name code building floor')
      .populate('createdBy', 'fullName phoneNumber role')
      .sort({ createdAt: -1 })
      .lean();

    res.json(await attachGuests(invitations));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// 2. POST /api/invitations - Submit single or group invitation (pending)
app.post('/api/invitations', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'department_lead' && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only a Department Lead can submit invitations' });
    }

    const deptId =
      req.user.role === 'admin'
        ? req.body.departmentId
        : req.user.departmentId?._id || req.user.departmentId;

    if (!deptId) {
      return res.status(400).json({ message: 'No department assigned to your account' });
    }

    const { invitationType, groupName, purpose, scheduledDate, visitDate, guests } = req.body;
    const finalDate = scheduledDate || visitDate;

    if (!purpose || !purpose.trim()) {
      return res.status(400).json({ message: 'Purpose of visit is required' });
    }
    if (!finalDate) {
      return res.status(400).json({ message: 'Scheduled date & time is required' });
    }
    if (!Array.isArray(guests) || guests.length === 0) {
      return res.status(400).json({ message: 'At least one guest is required' });
    }

    const cleanGuests = guests.map((g) => ({
      fullName: (g.fullName || '').trim(),
      phoneNumber: (g.phoneNumber || '').trim(),
      idNumber: (g.idNumber || '').trim(),
    }));

    if (cleanGuests.some((g) => !g.fullName || !g.phoneNumber)) {
      return res.status(400).json({ message: 'Each guest must have a full name and phone number' });
    }

    const resolvedType = invitationType || (cleanGuests.length > 1 ? 'group' : 'single');

    const invitation = await Invitation.create({
      departmentId: deptId,
      createdBy: req.user._id,
      hostPhoneNumber: req.user.phoneNumber,
      invitationType: resolvedType,
      groupName: resolvedType === 'group' ? (groupName || '').trim() : '',
      purpose: purpose.trim(),
      scheduledDate: new Date(finalDate),
      status: 'pending',
      gatekeeperFeedback: '',
    });

    const guestDocs = await GuestMember.insertMany(
      cleanGuests.map((g) => ({
        invitation: invitation._id,
        fullName: g.fullName,
        phoneNumber: g.phoneNumber,
        idNumber: g.idNumber,
      }))
    );

    await recordAudit(
      invitation._id,
      req.user._id,
      'created',
      `Created ${resolvedType} invitation with ${guestDocs.length} guest(s)`
    );

    const populated = await Invitation.findById(invitation._id)
      .populate('departmentId', 'name code building floor')
      .populate('createdBy', 'fullName phoneNumber role')
      .lean();

    res.status(201).json({ ...populated, guests: guestDocs });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 3. PUT /api/invitations/:id/resubmit - Edit & resubmit a sent_back invitation
app.put('/api/invitations/:id/resubmit', authMiddleware, async (req, res) => {
  try {
    const invitation = await Invitation.findById(req.params.id);
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }

    const userDeptId = String(req.user.departmentId?._id || req.user.departmentId || '');
    if (req.user.role === 'department_lead' && String(invitation.departmentId) !== userDeptId) {
      return res.status(403).json({ message: 'You can only resubmit your own department invitations' });
    }

    const { invitationType, groupName, purpose, scheduledDate, visitDate, guests } = req.body;
    const finalDate = scheduledDate || visitDate;

    if (purpose && purpose.trim()) invitation.purpose = purpose.trim();
    if (finalDate) invitation.scheduledDate = new Date(finalDate);

    if (Array.isArray(guests) && guests.length > 0) {
      const cleanGuests = guests.map((g) => ({
        fullName: (g.fullName || '').trim(),
        phoneNumber: (g.phoneNumber || '').trim(),
        idNumber: (g.idNumber || '').trim(),
      }));

      if (cleanGuests.some((g) => !g.fullName || !g.phoneNumber)) {
        return res.status(400).json({ message: 'Each guest must have a full name and phone number' });
      }

      const resolvedType = invitationType || (cleanGuests.length > 1 ? 'group' : 'single');
      invitation.invitationType = resolvedType;
      invitation.groupName = resolvedType === 'group' ? (groupName || '').trim() : '';

      await GuestMember.deleteMany({ invitation: invitation._id });
      await GuestMember.insertMany(
        cleanGuests.map((g) => ({
          invitation: invitation._id,
          fullName: g.fullName,
          phoneNumber: g.phoneNumber,
          idNumber: g.idNumber,
        }))
      );
    }

    invitation.status = 'pending';
    invitation.gatekeeperFeedback = '';
    await invitation.save();

    await recordAudit(invitation._id, req.user._id, 'resubmitted', 'Updated and resubmitted invitation');

    const populated = await Invitation.findById(invitation._id)
      .populate('departmentId', 'name code building floor')
      .populate('createdBy', 'fullName phoneNumber role')
      .lean();

    res.json(await attachGuests(populated));
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 4. PATCH /api/invitations/:id/decision - Gatekeeper approve / send_back / reject
app.patch('/api/invitations/:id/decision', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'gatekeeper' && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only Gatekeeper can make approval decisions' });
    }

    const { action, feedback } = req.body;
    const invitation = await Invitation.findById(req.params.id);
    if (!invitation) {
      return res.status(404).json({ message: 'Invitation not found' });
    }

    if (action === 'approve') {
      invitation.status = 'approved';
      invitation.gatekeeperFeedback = (feedback || '').trim();

      const guests = await GuestMember.find({ invitation: invitation._id });
      for (const guest of guests) {
        if (!guest.passToken) {
          guest.passToken = `PASS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
          await guest.save();
        }
      }
    } else if (action === 'send_back') {
      if (!feedback || !feedback.trim()) {
        return res.status(400).json({ message: 'Feedback note is required when sending back' });
      }
      invitation.status = 'sent_back';
      invitation.gatekeeperFeedback = feedback.trim();
    } else if (action === 'reject') {
      invitation.status = 'rejected';
      invitation.gatekeeperFeedback = (feedback || 'Rejected at gate review').trim();
    } else {
      return res.status(400).json({ message: 'Invalid action. Use approve, send_back, or reject.' });
    }

    await invitation.save();
    await recordAudit(
      invitation._id,
      req.user._id,
      action,
      feedback?.trim() || `Set status to ${invitation.status}`
    );

    const populated = await Invitation.findById(invitation._id)
      .populate('departmentId', 'name code building floor')
      .populate('createdBy', 'fullName phoneNumber role')
      .lean();

    res.json(await attachGuests(populated));
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// 5. Public Pass Lookup (/lookup and /pass)
async function handlePassLookup(req, res) {
  try {
    const raw = (req.query.passToken || req.query.phoneNumber || req.query.query || '').trim();
    if (!raw) {
      return res.status(400).json({ message: 'Provide a phone number or PASS-... token' });
    }

    const guest = await GuestMember.findOne({
      $or: [{ passToken: raw.toUpperCase() }, { phoneNumber: raw }],
    })
      .sort({ createdAt: -1 })
      .lean();

    if (!guest) {
      return res.status(404).json({ message: 'No guest pass found for that phone number or token' });
    }

    const invitation = await Invitation.findById(guest.invitation)
      .populate('departmentId', 'name code building floor')
      .populate('createdBy', 'fullName phoneNumber')
      .lean();

    res.json({ guest, invitation });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
}
app.get('/api/invitations/lookup', handlePassLookup);
app.get('/api/invitations/pass', handlePassLookup);

// 6. POST /api/invitations/check-in - Gatekeeper checks guest in & shows destination department
app.post('/api/invitations/check-in', authMiddleware, async (req, res) => {
  try {
    if (req.user.role !== 'gatekeeper' && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Only Gatekeeper can check in guests' });
    }

    const raw = (req.body.passToken || req.body.phoneNumber || '').trim();
    if (!raw) {
      return res.status(400).json({ message: 'Provide a phone number or PASS-... token' });
    }

    const guest = await GuestMember.findOne({
      $or: [{ passToken: raw.toUpperCase() }, { phoneNumber: raw }],
    }).sort({ createdAt: -1 });

    if (!guest) {
      return res.status(404).json({ message: 'ACCESS DENIED: No guest found for that pass or phone' });
    }

    const invitation = await Invitation.findById(guest.invitation)
      .populate('departmentId', 'name code building floor')
      .populate('createdBy', 'fullName phoneNumber');

    if (!invitation || invitation.status !== 'approved') {
      return res.status(400).json({
        message: `ACCESS DENIED: Invitation is ${invitation ? invitation.status.toUpperCase() : 'NOT FOUND'}`,
      });
    }

    if (guest.checkedIn) {
      const deptName = invitation.departmentId?.name || 'assigned department';
      return res.status(400).json({
        message: `${guest.fullName} is already checked in for ${deptName}`,
      });
    }

    guest.checkedIn = true;
    guest.checkedInAt = new Date();
    await guest.save();

    const dept = invitation.departmentId;
    const deptName = dept?.name || 'Assigned Department';
    const deptCode = dept?.code ? ` (${dept.code})` : '';
    const location = [dept?.building, dept?.floor].filter(Boolean).join(' - ');

    await recordAudit(
      invitation._id,
      req.user._id,
      'checked_in',
      `${guest.fullName} checked in -> ${deptName}`
    );

    res.json({
      message: `ALLOWED: Direct ${guest.fullName} to ${deptName}${deptCode}${
        location ? ` [${location}]` : ''
      } • Host: ${invitation.createdBy?.fullName || 'Department Lead'}`,
      department: dept,
      purpose: invitation.purpose,
      guest,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Start server after MongoDB connects
const PORT = process.env.PORT || 5000;
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => {
    console.log('MongoDB connected');
    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
  .catch((err) => {
    console.error('MongoDB connection error:', err.message);
    process.exit(1);
  });
  mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    console.log('MongoDB connected');

    try {
      const col = mongoose.connection.collection('guestmembers');
      await col.updateMany({ passToken: '' }, { $unset: { passToken: '' } });
      await col.dropIndex('passToken_1').catch(() => {});
      await col.createIndex({ passToken: 1 }, { unique: true, sparse: true });
    } catch (idxErr) {
      console.error('Index sync warning:', idxErr.message);
    }

    app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
  })
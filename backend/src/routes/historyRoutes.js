const express = require('express');
const Invitation = require('../models/Invitation');
const GuestMember = require('../models/GuestMember');
const AuditLog = require('../models/AuditLog');
const { requireAnyPermission } = require('../middleware/auth');
const { hasPermissionInMatrix } = require('../rbac/permissions');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createHistoryRoutes({ requireAuth }) {
  const router = express.Router();

  router.get(
    '/history',
    requireAuth,
    requireAnyPermission([
      ['history', 'read_own'],
      ['history', 'read_all'],
    ]),
    async (req, res, next) => {
      try {
        const canReadAll =
          req.user.role === 'admin' || hasPermissionInMatrix(req.permissions, 'history', 'read_all');

        const page = Math.max(1, Number(req.query.page) || 1);
        const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 15));
        const skip = (page - 1) * limit;

        const filter = {};
        if (!canReadAll) {
          const deptId = req.user.departmentId?._id || req.user.departmentId;
          if (!deptId) {
            return res.json({ items: [], total: 0, page, totalPages: 1 });
          }
          filter.departmentId = deptId;
        } else if (req.query.departmentId && req.query.departmentId !== 'ALL') {
          filter.departmentId = req.query.departmentId;
        }

        if (req.query.status && req.query.status !== 'ALL') {
          filter.status = req.query.status;
        }
        if (req.query.source && req.query.source !== 'ALL') {
          filter.source = req.query.source;
        }

        if (req.query.from || req.query.to) {
          filter.createdAt = {};
          if (req.query.from) filter.createdAt.$gte = new Date(req.query.from);
          if (req.query.to) {
            const end = new Date(req.query.to);
            end.setHours(23, 59, 59, 999);
            filter.createdAt.$lte = end;
          }
        }

        const q = String(req.query.q || '').trim();
        const checkedInFilter = req.query.checkedIn;

        if (q || checkedInFilter === 'true' || checkedInFilter === 'false') {
          const guestMatch = {};
          if (checkedInFilter === 'true') guestMatch.checkedIn = true;
          if (checkedInFilter === 'false') guestMatch.checkedIn = false;

          if (q) {
            const rx = new RegExp(escapeRegex(q), 'i');
            const matchingGuests = await GuestMember.find({
              ...guestMatch,
              $or: [
                { fullName: rx },
                { phoneNumber: rx },
                { idNumber: rx },
                { passToken: rx },
              ],
            })
              .select('invitation')
              .lean();
            const guestInvIds = matchingGuests.map((g) => g.invitation);

            filter.$or = [
              { _id: { $in: guestInvIds } },
              { purpose: rx },
              { groupName: rx },
              { createdByName: rx },
            ];
          } else {
            const matchingGuests = await GuestMember.find(guestMatch).select('invitation').lean();
            filter._id = { $in: matchingGuests.map((g) => g.invitation) };
          }
        }

        const [total, invitations] = await Promise.all([
          Invitation.countDocuments(filter),
          Invitation.find(filter)
            .populate('departmentId', 'name code building floor')
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .lean(),
        ]);

        const invIds = invitations.map((i) => i._id);
        const [guests, logs] = await Promise.all([
          GuestMember.find({ invitation: { $in: invIds } }).sort({ createdAt: 1 }).lean(),
          AuditLog.find({ invitation: { $in: invIds } }).sort({ createdAt: 1 }).lean(),
        ]);

        const guestsByInv = guests.reduce((acc, g) => {
          const k = String(g.invitation);
          acc[k] = acc[k] || [];
          acc[k].push(g);
          return acc;
        }, {});

        const logsByInv = logs.reduce((acc, l) => {
          const k = String(l.invitation);
          acc[k] = acc[k] || [];
          acc[k].push(l);
          return acc;
        }, {});

        const items = invitations.map((inv) => ({
          ...inv,
          guests: guestsByInv[String(inv._id)] || [],
          auditLogs: logsByInv[String(inv._id)] || [],
        }));

        res.json({
          items,
          total,
          page,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        });
      } catch (err) {
        next(err);
      }
    }
  );

  router.get(
    '/history/audit-logs',
    requireAuth,
    requireAnyPermission([
      ['history', 'read_own'],
      ['history', 'read_all'],
    ]),
    async (req, res, next) => {
      try {
        const canReadAll =
          req.user.role === 'admin' || hasPermissionInMatrix(req.permissions, 'history', 'read_all');

        const filter = {};
        if (!canReadAll) {
          const deptId = req.user.departmentId?._id || req.user.departmentId;
          if (!deptId) return res.json([]);
          const deptInvIds = await Invitation.find({ departmentId: deptId }).distinct('_id');
          filter.invitation = { $in: deptInvIds };
        }

        const logs = await AuditLog.find(filter).sort({ createdAt: -1 }).limit(100).lean();
        res.json(logs);
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

module.exports = { createHistoryRoutes };

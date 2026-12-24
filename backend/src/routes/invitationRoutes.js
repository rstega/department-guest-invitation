const express = require('express');
const crypto = require('crypto');
const { z } = require('zod');
const Department = require('../models/Department');
const Invitation = require('../models/Invitation');
const GuestMember = require('../models/GuestMember');
const { requireAuth: _unused, requirePermission, requireAnyPermission } = require('../middleware/auth');
const { hasPermissionInMatrix } = require('../rbac/permissions');
const { encrypt, sanitizePhotoDataUrl } = require('../utils/crypto');
const { parseFaydaQr } = require('../utils/fayda');
const { parseMrz } = require('../utils/mrz');
const { recordAudit } = require('../services/auditService');
const { dispatchBotNotification, dispatchGuestStayPass } = require('../services/botService');
const { computeDefaultValidUntil, computeClearanceVerdict } = require('../utils/verdict');
const { findBestMatchingGuest, escapeRegex } = require('../utils/guestSearch');
const { AppError } = require('../utils/errors');

const optStr = (max = 64) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => v || '');

const guestInputSchema = z.object({
  fullName: z.string().trim().min(2, 'Guest full name is required').max(140),
  phoneNumber: optStr(32),
  telegramChatId: optStr(64),
  idType: z.enum(['manual', 'fayda', 'passport', 'national_id']).optional().default('manual'),
  idNumber: optStr(64),
  dateOfBirth: optStr(32),
  sex: z
    .enum(['M', 'F', 'X', ''])
    .nullable()
    .optional()
    .transform((v) => v || ''),
  nationality: optStr(16),
  expiryDate: optStr(32),
  photoDataUrl: z
    .string()
    .nullable()
    .optional()
    .transform((v) => v || ''),
  rawCredential: z
    .string()
    .max(32000)
    .nullable()
    .optional()
    .transform((v) => v || ''),
});

const invitationInputSchema = z.object({
  departmentId: z.string().trim().optional(),
  invitationType: z.enum(['single', 'group']).optional(),
  groupName: z.string().trim().max(120).optional().default(''),
  purpose: z.string().trim().min(2, 'Purpose of visit is required').max(300),
  scheduledDate: z.string().min(1, 'Scheduled date & time is required'),
  stayHours: z.coerce.number().min(1).max(720).optional(),
  validUntil: z.string().optional(),
  guests: z.array(guestInputSchema).min(1, 'At least one guest is required').max(50),
});

const doorRequestSchema = z.object({
  departmentId: z.string().trim().min(1, 'Target department is required'),
  purpose: z.string().trim().min(2, 'Purpose of visit is required').max(300),
  stayHours: z.coerce.number().min(1).max(720).optional(),
  guest: guestInputSchema,
});

const decisionSchema = z.object({
  action: z.enum(['approve', 'send_back', 'reject']),
  feedback: z.string().trim().max(400).optional().default(''),
  stayHours: z.coerce.number().min(1).max(720).optional(),
  validUntil: z.string().optional(),
});

const verifySchema = z.object({
  query: z.string().trim().max(140).optional().default(''),
  passToken: z.string().trim().max(40).optional().default(''),
  phoneNumber: z.string().trim().max(32).optional().default(''),
  idNumber: z.string().trim().max(64).optional().default(''),
  fullName: z.string().trim().max(140).optional().default(''),
  faydaQrText: z.string().max(32000).optional().default(''),
  mrzText: z.string().max(4000).optional().default(''),
  scannedProfile: guestInputSchema.partial().optional().nullable(),
});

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

function normalizeGuestDocs(guests, invitationId) {
  return guests.map((g) => {
    const safePhoto = sanitizePhotoDataUrl(g.photoDataUrl);
    return {
      invitation: invitationId,
      fullName: g.fullName.trim(),
      phoneNumber: (g.phoneNumber || '').trim(),
      telegramChatId: (g.telegramChatId || '').trim(),
      idType: g.idType || 'manual',
      idNumber: (g.idNumber || '').trim(),
      dateOfBirth: (g.dateOfBirth || '').trim(),
      sex: g.sex || '',
      nationality: (g.nationality || '').trim(),
      expiryDate: (g.expiryDate || '').trim(),
      photoDataUrl: safePhoto,
      rawCredentialEncrypted: g.rawCredential ? encrypt(g.rawCredential) : '',
    };
  });
}

function createInvitationRoutes({ requireAuth, lookupLimiter }) {
  const router = express.Router();

  // 1. GET /api/invitations
  router.get(
    '/invitations',
    requireAuth,
    requireAnyPermission([
      ['invitation', 'read_own'],
      ['invitation', 'read_all'],
    ]),
    async (req, res, next) => {
      try {
        const canReadAll =
          req.user.role === 'admin' || hasPermissionInMatrix(req.permissions, 'invitation', 'read_all');

        const filter = {};
        if (!canReadAll) {
          const deptId = req.user.departmentId?._id || req.user.departmentId;
          if (!deptId) return res.json([]);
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

        const invitations = await Invitation.find(filter)
          .populate('departmentId', 'name code building floor')
          .sort({ createdAt: -1 })
          .limit(200)
          .lean();

        res.json(await attachGuests(invitations));
      } catch (err) {
        next(err);
      }
    }
  );

  // 2. POST /api/invitations (Department creates invitation)
  router.post(
    '/invitations',
    requireAuth,
    requirePermission('invitation', 'create'),
    async (req, res, next) => {
      try {
        const data = invitationInputSchema.parse(req.body);
        const canPickAnyDept =
          req.user.role === 'admin' || hasPermissionInMatrix(req.permissions, 'invitation', 'read_all');

        const deptId = canPickAnyDept && data.departmentId
          ? data.departmentId
          : req.user.departmentId?._id || req.user.departmentId;

        if (!deptId) {
          throw new AppError({
            statusCode: 400,
            code: 'NO_DEPARTMENT',
            message: 'No department assigned to your staff account.',
          });
        }

        const department = await Department.findById(deptId).lean();
        if (!department) {
          throw new AppError({ statusCode: 404, code: 'DEPARTMENT_NOT_FOUND', message: 'Department not found' });
        }

        if (data.guests.some((g) => !g.phoneNumber && !g.idNumber)) {
          throw new AppError({
            statusCode: 400,
            code: 'CONTACT_OR_ID_REQUIRED',
            message: 'Each guest must have either a phone number or an ID/Passport/FIN number.',
          });
        }

        const resolvedType = data.invitationType || (data.guests.length > 1 ? 'group' : 'single');
        const invitation = await Invitation.create({
          departmentId: department._id,
          createdById: req.user.id,
          createdByName: req.user.fullName,
          createdByRole: req.user.role,
          hostPhoneNumber: req.user.phoneNumber || '',
          source: 'department',
          invitationType: resolvedType,
          groupName: resolvedType === 'group' ? data.groupName : '',
          purpose: data.purpose,
          scheduledDate: new Date(data.scheduledDate),
          validUntil: data.validUntil
            ? new Date(data.validUntil)
            : data.stayHours
              ? computeDefaultValidUntil(data.scheduledDate, data.stayHours)
              : null,
          status: 'pending',
          gatekeeperFeedback: '',
        });

        const guestDocs = await GuestMember.insertMany(normalizeGuestDocs(data.guests, invitation._id));

        await recordAudit({
          invitationId: invitation._id,
          user: req.user,
          action: 'created',
          details: `Created ${resolvedType} invitation with ${guestDocs.length} guest(s) for ${department.name}`,
        });

        void dispatchBotNotification({
          event: 'invitation_created',
          invitation,
          guests: guestDocs,
          department,
          actor: req.user,
        });

        const populated = await Invitation.findById(invitation._id)
          .populate('departmentId', 'name code building floor')
          .lean();

        res.status(201).json({ ...populated, guests: guestDocs });
      } catch (err) {
        next(err);
      }
    }
  );

  // 3. POST /api/invitations/door-request (Security / Door staff requests entry to a precise department)
  router.post(
    '/invitations/door-request',
    requireAuth,
    requirePermission('gate', 'request_entry'),
    async (req, res, next) => {
      try {
        const data = doorRequestSchema.parse(req.body);
        const department = await Department.findById(data.departmentId).lean();
        if (!department) {
          throw new AppError({
            statusCode: 404,
            code: 'DEPARTMENT_NOT_FOUND',
            message: 'Target department does not exist.',
          });
        }

        const invitation = await Invitation.create({
          departmentId: department._id,
          createdById: req.user.id,
          createdByName: req.user.fullName,
          createdByRole: req.user.role,
          hostPhoneNumber: req.user.phoneNumber || '',
          source: 'door_request',
          invitationType: 'single',
          groupName: '',
          purpose: data.purpose,
          scheduledDate: new Date(),
          validUntil: data.stayHours ? computeDefaultValidUntil(new Date(), data.stayHours) : null,
          status: 'pending',
          gatekeeperFeedback: '',
        });

        const [guestDoc] = await GuestMember.insertMany(normalizeGuestDocs([data.guest], invitation._id));

        await recordAudit({
          invitationId: invitation._id,
          user: req.user,
          action: 'door_entry_requested',
          details: `Door security requested entry for ${guestDoc.fullName} (${guestDoc.idType.toUpperCase()}) to ${department.name}`,
        });

        const botResult = await dispatchBotNotification({
          event: 'door_entry_requested',
          invitation,
          guests: [guestDoc],
          department,
          actor: req.user,
          note: 'Visitor is at the gate awaiting department approval.',
        });

        const populated = await Invitation.findById(invitation._id)
          .populate('departmentId', 'name code building floor')
          .lean();

        res.status(201).json({
          ...populated,
          guests: [guestDoc],
          botNotification: botResult,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // 4. PUT /api/invitations/:id/resubmit (Host edits and resubmits a sent_back invitation)
  router.put(
    '/invitations/:id/resubmit',
    requireAuth,
    requirePermission('invitation', 'update_own'),
    async (req, res, next) => {
      try {
        const invitation = await Invitation.findById(req.params.id);
        if (!invitation) {
          throw new AppError({ statusCode: 404, code: 'NOT_FOUND', message: 'Invitation not found' });
        }

        const canReadAll =
          req.user.role === 'admin' || hasPermissionInMatrix(req.permissions, 'invitation', 'read_all');
        const userDeptId = String(req.user.departmentId?._id || req.user.departmentId || '');
        if (!canReadAll && String(invitation.departmentId) !== userDeptId) {
          throw new AppError({
            statusCode: 403,
            code: 'FORBIDDEN',
            message: 'You can only resubmit your own department invitations.',
          });
        }

        if (invitation.status !== 'sent_back') {
          throw new AppError({
            statusCode: 400,
            code: 'INVALID_STATUS',
            message: 'Only sent-back invitations can be edited and resubmitted.',
          });
        }

        const data = invitationInputSchema.partial().parse(req.body);
        if (data.purpose) invitation.purpose = data.purpose;
        if (data.scheduledDate) invitation.scheduledDate = new Date(data.scheduledDate);

        if (Array.isArray(data.guests) && data.guests.length > 0) {
          const resolvedType = data.invitationType || (data.guests.length > 1 ? 'group' : 'single');
          invitation.invitationType = resolvedType;
          invitation.groupName = resolvedType === 'group' ? data.groupName || '' : '';
          await GuestMember.deleteMany({ invitation: invitation._id });
          await GuestMember.insertMany(normalizeGuestDocs(data.guests, invitation._id));
        }

        invitation.status = 'pending';
        invitation.gatekeeperFeedback = '';
        await invitation.save();

        await recordAudit({
          invitationId: invitation._id,
          user: req.user,
          action: 'resubmitted',
          details: 'Updated and resubmitted sent-back invitation',
        });

        const populated = await Invitation.findById(invitation._id)
          .populate('departmentId', 'name code building floor')
          .lean();
        res.json(await attachGuests(populated));
      } catch (err) {
        next(err);
      }
    }
  );

  // 5. PATCH /api/invitations/:id/decision (Approve / Send Back / Reject)
  router.patch('/invitations/:id/decision', requireAuth, async (req, res, next) => {
    try {
      const { action, feedback, stayHours, validUntil } = decisionSchema.parse(req.body);

      const actionPermissionMap = {
        approve: 'approve',
        send_back: 'send_back',
        reject: 'reject',
      };
      const neededAction = actionPermissionMap[action];
      const hasActionPerm =
        req.user.role === 'admin' || hasPermissionInMatrix(req.permissions, 'invitation', neededAction);
      if (!hasActionPerm) {
        throw new AppError({
          statusCode: 403,
          code: 'FORBIDDEN',
          message: `Missing permission: invitation:${neededAction}`,
        });
      }

      const invitation = await Invitation.findById(req.params.id);
      if (!invitation) {
        throw new AppError({ statusCode: 404, code: 'NOT_FOUND', message: 'Invitation not found' });
      }

      const canReadAll =
        req.user.role === 'admin' || hasPermissionInMatrix(req.permissions, 'invitation', 'read_all');
      const userDeptId = String(req.user.departmentId?._id || req.user.departmentId || '');

      if (!canReadAll) {
        // Department leads can only decide on incoming door_request entries targeted to their own department
        if (invitation.source !== 'door_request' || String(invitation.departmentId) !== userDeptId) {
          throw new AppError({
            statusCode: 403,
            code: 'FORBIDDEN',
            message: 'Department staff can only approve or reject incoming door entry requests for their department.',
          });
        }
      }

      if (action === 'approve') {
        invitation.status = 'approved';
        invitation.gatekeeperFeedback = feedback;
        invitation.validUntil = validUntil
          ? new Date(validUntil)
          : invitation.validUntil || computeDefaultValidUntil(invitation.scheduledDate, stayHours);
        const guests = await GuestMember.find({ invitation: invitation._id });
        for (const guest of guests) {
          if (!guest.passToken) {
            guest.passToken = `PASS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
            await guest.save();
          }
        }
      } else if (action === 'send_back') {
        if (!feedback) {
          throw new AppError({
            statusCode: 400,
            code: 'FEEDBACK_REQUIRED',
            message: 'A feedback note is required when sending an invitation back.',
          });
        }
        invitation.status = 'sent_back';
        invitation.gatekeeperFeedback = feedback;
      } else if (action === 'reject') {
        invitation.status = 'rejected';
        invitation.gatekeeperFeedback = feedback || 'Entry request denied';
      }

      invitation.reviewedById = req.user.id;
      invitation.reviewedByName = req.user.fullName;
      invitation.reviewedAt = new Date();
      await invitation.save();

      await recordAudit({
        invitationId: invitation._id,
        user: req.user,
        action,
        details: feedback || `Set status to ${invitation.status}`,
      });

      const populated = await Invitation.findById(invitation._id)
        .populate('departmentId', 'name code building floor botChatId')
        .lean();
      const enriched = await attachGuests(populated);

      void dispatchBotNotification({
        event: 'invitation_decided',
        invitation: enriched,
        guests: enriched.guests,
        department: enriched.departmentId,
        actor: req.user,
        note: feedback,
      });

      if (action === 'approve') {
        for (const g of enriched.guests || []) {
          void dispatchGuestStayPass({
            event: 'approved',
            guest: g,
            invitation: enriched,
            department: enriched.departmentId,
          });
        }
      }

      res.json(enriched);
    } catch (err) {
      next(err);
    }
  });

  // 6. POST /api/invitations/verify (Scan Fayda QR / Passport MRZ / Pass / Phone to verify clearance + show photo & status)
  router.post(
    '/invitations/verify',
    requireAuth,
    requirePermission('gate', 'verify'),
    async (req, res, next) => {
      try {
        const data = verifySchema.parse(req.body);

        let scanned = null;
        if (data.faydaQrText) {
          const parsed = parseFaydaQr(data.faydaQrText);
          if (!parsed) {
            throw new AppError({ statusCode: 400, code: 'INVALID_FAYDA', message: 'Could not decode Fayda QR payload.' });
          }
          scanned = {
            idType: 'fayda',
            fullName: parsed.name,
            idNumber: parsed.fin,
            dateOfBirth: parsed.dateOfBirth,
            sex: parsed.sex,
            nationality: 'ETH',
            photoDataUrl: parsed.photoDataUrl || '',
          };
        } else if (data.mrzText) {
          const parsed = parseMrz(data.mrzText);
          if (!parsed) {
            throw new AppError({ statusCode: 400, code: 'INVALID_MRZ', message: 'Could not parse passport/ID MRZ.' });
          }
          scanned = {
            idType: parsed.documentType === 'passport' ? 'passport' : 'national_id',
            fullName: parsed.fullName,
            idNumber: parsed.documentNumber,
            dateOfBirth: parsed.dateOfBirth,
            expiryDate: parsed.expiryDate,
            sex: parsed.sex,
            nationality: parsed.nationality,
            photoDataUrl: '',
          };
        } else if (data.scannedProfile) {
          const sp = data.scannedProfile;
          scanned = {
            idType: sp.idType || 'manual',
            fullName: sp.fullName || '',
            idNumber: sp.idNumber || '',
            dateOfBirth: sp.dateOfBirth || '',
            expiryDate: sp.expiryDate || '',
            sex: sp.sex || '',
            nationality: sp.nationality || '',
            photoDataUrl: sanitizePhotoDataUrl(sp.photoDataUrl),
          };
        }

        const token = data.passToken.toUpperCase();
        const phone = data.phoneNumber;
        const idNum = scanned?.idNumber || data.idNumber;
        const nameQuery = scanned?.fullName || data.fullName;
        const freeQuery = data.query;

        if (!token && !phone && !idNum && !nameQuery && !freeQuery) {
          throw new AppError({
            statusCode: 400,
            code: 'QUERY_REQUIRED',
            message: 'Scan a Fayda QR / Passport or enter a Pass Code, Phone Number, Name, or ID Number.',
          });
        }

        const { guest: matchedGuest, invitation: matchedInvitation } = await findBestMatchingGuest({
          passToken: token,
          phoneNumber: phone,
          idNumber: idNum,
          fullName: nameQuery,
          query: freeQuery,
        });

        const verdict = computeClearanceVerdict(matchedGuest, matchedInvitation);
        const mergedProfile = {
          ...(matchedGuest || {}),
          ...(scanned
            ? {
                fullName: scanned.fullName || matchedGuest?.fullName || '',
                idType: scanned.idType,
                idNumber: scanned.idNumber || matchedGuest?.idNumber || '',
                dateOfBirth: scanned.dateOfBirth || matchedGuest?.dateOfBirth || '',
                sex: scanned.sex || matchedGuest?.sex || '',
                nationality: scanned.nationality || matchedGuest?.nationality || '',
                expiryDate: scanned.expiryDate || matchedGuest?.expiryDate || '',
                photoDataUrl: scanned.photoDataUrl || matchedGuest?.photoDataUrl || '',
              }
            : {}),
        };

        res.json({
          ...verdict,
          scanned,
          guest: mergedProfile,
          invitation: matchedInvitation,
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // 7. POST /api/invitations/check-in
  router.post(
    '/invitations/check-in',
    requireAuth,
    requirePermission('gate', 'checkin'),
    async (req, res, next) => {
      try {
        const { guestId, passToken, phoneNumber, idNumber, scannedPhotoDataUrl } = req.body || {};
        let guest = null;

        if (guestId) {
          guest = await GuestMember.findById(guestId);
        } else {
          const raw = String(passToken || phoneNumber || idNumber || '').trim();
          if (!raw) {
            throw new AppError({
              statusCode: 400,
              code: 'IDENTIFIER_REQUIRED',
              message: 'Provide a pass code, phone number, ID/FIN, or scan a visitor ID.',
            });
          }
          guest = await GuestMember.findOne({
            $or: [
              { passToken: raw.toUpperCase() },
              { phoneNumber: raw },
              { idNumber: new RegExp(`^${escapeRegex(raw)}$`, 'i') },
            ],
          }).sort({ createdAt: -1 });
        }

        if (!guest) {
          throw new AppError({
            statusCode: 404,
            code: 'GUEST_NOT_FOUND',
            message: 'ACCESS DENIED: No guest found for that pass, phone, or ID.',
          });
        }

        const invitation = await Invitation.findById(guest.invitation).populate(
          'departmentId',
          'name code building floor botChatId'
        );

        if (!invitation || invitation.status !== 'approved') {
          throw new AppError({
            statusCode: 400,
            code: 'NOT_APPROVED',
            message: `ACCESS DENIED: Invitation is ${invitation ? invitation.status.toUpperCase() : 'NOT FOUND'}`,
          });
        }

        if (invitation.validUntil && Date.now() > new Date(invitation.validUntil).getTime()) {
          throw new AppError({
            statusCode: 400,
            code: 'STAY_EXPIRED',
            message: `ACCESS DENIED: Stay pass expired on ${new Date(invitation.validUntil).toLocaleString()}`,
          });
        }

        if (guest.checkedIn) {
          const deptName = invitation.departmentId?.name || 'assigned department';
          throw new AppError({
            statusCode: 400,
            code: 'ALREADY_CHECKED_IN',
            message: `${guest.fullName} is already checked in for ${deptName}.`,
          });
        }

        if (!guest.passToken) {
          guest.passToken = `PASS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        }
        if (!invitation.validUntil) {
          invitation.validUntil = computeDefaultValidUntil(invitation.scheduledDate, 12);
          await invitation.save();
        }

        const safePhoto = sanitizePhotoDataUrl(scannedPhotoDataUrl);
        if (safePhoto && !guest.photoDataUrl) {
          guest.photoDataUrl = safePhoto;
        }

        guest.checkedIn = true;
        guest.checkedInAt = new Date();
        guest.checkedInById = req.user.id;
        guest.checkedInByName = req.user.fullName;
        await guest.save();

        const dept = invitation.departmentId;
        const deptName = dept?.name || 'Assigned Department';
        const deptCode = dept?.code ? ` (${dept.code})` : '';
        const location = [dept?.building, dept?.floor].filter(Boolean).join(' - ');

        await recordAudit({
          invitationId: invitation._id,
          user: req.user,
          action: 'checked_in',
          details: `${guest.fullName} checked in -> ${deptName} (Stay ID: ${guest.passToken})`,
        });

        const botResult = await dispatchBotNotification({
          event: 'guest_arrived',
          invitation,
          guests: [guest],
          department: dept,
          actor: req.user,
          note: location ? `Directed to ${location}` : '',
        });

        const stayDelivery = await dispatchGuestStayPass({
          event: 'checked_in',
          guest,
          invitation,
          department: dept,
        });

        res.json({
          message: `WELCOME: Direct ${guest.fullName} to ${deptName}${deptCode}${location ? ` [${location}]` : ''}`,
          department: dept,
          purpose: invitation.purpose,
          invitation,
          guest,
          botNotification: botResult,
          stayPass: {
            passToken: guest.passToken,
            approvedAt: invitation.reviewedAt || invitation.scheduledDate,
            validUntil: invitation.validUntil,
            ...stayDelivery,
          },
        });
      } catch (err) {
        next(err);
      }
    }
  );

  // 8. Public Pass Lookup & Recovery (supports PASS-..., Phone, Name, ID/Passport/FIN, Fayda QR, MRZ)
  async function handlePassLookup(req, res, next) {
    try {
      const passToken = String(req.query.passToken || '').trim();
      const phoneNumber = String(req.query.phoneNumber || '').trim();
      const idNumber = String(req.query.idNumber || '').trim();
      const fullName = String(req.query.fullName || '').trim();
      const rawQuery = String(req.query.query || '').trim();
      const faydaQrText = String(req.query.faydaQrText || '').trim();
      const mrzText = String(req.query.mrzText || '').trim();

      let parsedId = idNumber;
      let parsedName = fullName;

      if (faydaQrText) {
        const parsed = parseFaydaQr(faydaQrText);
        if (!parsed) {
          throw new AppError({ statusCode: 400, code: 'INVALID_FAYDA', message: 'Could not decode Fayda QR.' });
        }
        parsedId = parsed.fin || parsedId;
        parsedName = parsed.name || parsedName;
      } else if (mrzText) {
        const parsed = parseMrz(mrzText);
        if (!parsed) {
          throw new AppError({ statusCode: 400, code: 'INVALID_MRZ', message: 'Could not parse passport MRZ.' });
        }
        parsedId = parsed.documentNumber || parsedId;
        parsedName = parsed.fullName || parsedName;
      }

      const combined = passToken || phoneNumber || parsedId || parsedName || rawQuery;
      if (!combined) {
        throw new AppError({
          statusCode: 400,
          code: 'QUERY_REQUIRED',
          message: 'Enter your PASS-... ID, phone number, full name, or scan Fayda QR / Passport.',
        });
      }

      if (!passToken && !phoneNumber && !parsedId && (rawQuery || parsedName).length < 3) {
        throw new AppError({
          statusCode: 400,
          code: 'QUERY_TOO_SHORT',
          message: 'Please enter at least 3 characters to search by name or ID.',
        });
      }

      const { guest, invitation } = await findBestMatchingGuest({
        passToken,
        phoneNumber,
        idNumber: parsedId,
        fullName: parsedName,
        query: rawQuery,
      });

      if (!guest) {
        throw new AppError({
          statusCode: 404,
          code: 'NOT_FOUND',
          message: 'No guest pass found matching that Stay ID, phone number, name, or ID.',
        });
      }

      const verdict = computeClearanceVerdict(guest, invitation);

      // Mask full name slightly for public lookup (e.g., "Abebe B.") while returning Stay ID & status
      const nameParts = guest.fullName.split(/\s+/).filter(Boolean);
      const maskedName =
        nameParts.length > 1
          ? `${nameParts[0]} ${nameParts.slice(1).map((p) => `${p[0]}.`).join(' ')}`
          : guest.fullName;

      res.json({
        clearance: verdict.clearance,
        trafficColor: verdict.trafficColor,
        stayStatus: verdict.stayStatus,
        welcome: verdict.welcome,
        headline: verdict.headline,
        detail: verdict.detail,
        guest: {
          fullName: maskedName,
          passToken: guest.passToken,
          checkedIn: guest.checkedIn,
          checkedInAt: guest.checkedInAt,
        },
        invitation: invitation
          ? {
              status: invitation.status,
              purpose: invitation.purpose,
              scheduledDate: invitation.scheduledDate,
              approvedAt: invitation.reviewedAt || invitation.createdAt,
              validUntil: invitation.validUntil,
              departmentId: invitation.departmentId,
            }
          : null,
      });
    } catch (err) {
      next(err);
    }
  }

  router.get('/invitations/lookup', lookupLimiter, handlePassLookup);
  router.get('/invitations/pass', lookupLimiter, handlePassLookup);

  // 9. POST /api/invitations/stay-pass/resend (Staff manually re-sends Stay ID via SMS / Telegram)
  router.post(
    '/invitations/stay-pass/resend',
    requireAuth,
    requireAnyPermission([
      ['gate', 'verify'],
      ['gate', 'checkin'],
      ['invitation', 'approve'],
    ]),
    async (req, res, next) => {
      try {
        const { guestId, phoneNumber, telegramChatId } = req.body || {};
        const guest = await GuestMember.findById(guestId);
        if (!guest) {
          throw new AppError({ statusCode: 404, code: 'NOT_FOUND', message: 'Guest not found' });
        }
        const invitation = await Invitation.findById(guest.invitation)
          .populate('departmentId', 'name code building floor')
          .lean();
        if (!invitation || invitation.status !== 'approved') {
          throw new AppError({
            statusCode: 400,
            code: 'NOT_APPROVED',
            message: 'Stay Pass can only be sent for approved invitations.',
          });
        }
        if (phoneNumber) guest.phoneNumber = String(phoneNumber).trim();
        if (telegramChatId) guest.telegramChatId = String(telegramChatId).trim();
        if (!guest.passToken) {
          guest.passToken = `PASS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
        }
        await guest.save();

        const delivery = await dispatchGuestStayPass({
          event: 'approved',
          guest,
          invitation,
          department: invitation.departmentId,
          forceSms: Boolean(guest.phoneNumber),
        });
        res.json({ guest, delivery });
      } catch (err) {
        next(err);
      }
    }
  );

  return router;
}

module.exports = { createInvitationRoutes, computeClearanceVerdict };

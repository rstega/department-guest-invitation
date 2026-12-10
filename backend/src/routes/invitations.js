const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const Invitation = require('../models/Invitation');
const GuestMember = require('../models/GuestMember');
const AuditLog = require('../models/AuditLog');
const { requireAuth, requireRole } = require('../middleware/auth');

router.post('/', requireAuth, requireRole('department'), async (req, res) => {
  try {
    const { groupOrOrganizationName, purpose, scheduledDate, guests } = req.body;
    if (!Array.isArray(guests) || guests.length === 0) {
      return res.status(400).json({ message: 'At least one guest with a phone number is required.' });
    }

    const invitation = await Invitation.create({
      departmentId: req.user.departmentId,
      createdBy: req.user._id,
      hostPhoneNumber: req.user.phoneNumber,
      visitType: guests.length > 1 ? 'group' : 'single',
      groupOrOrganizationName,
      purpose,
      scheduledDate,
      status: 'pending',
    });

    const guestDocs = await GuestMember.insertMany(
      guests.map((g) => ({
        invitationId: invitation._id,
        fullName: g.fullName,
        phoneNumber: g.phoneNumber,
        idNumberOrCompany: g.idNumberOrCompany || '',
      }))
    );

    await AuditLog.create({
      invitationId: invitation._id,
      actorId: req.user._id,
      action: 'created',
      note: `Submitted ${guestDocs.length} guest(s) for review.`,
    });

    res.status(201).json({ invitation, guests: guestDocs });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/my-department', requireAuth, requireRole('department'), async (req, res) => {
  try {
    const invitations = await Invitation.find({ departmentId: req.user.departmentId }).sort({ createdAt: -1 }).lean();
    const ids = invitations.map((inv) => inv._id);
    const guests = await GuestMember.find({ invitationId: { $in: ids } }).lean();
    const result = invitations.map((inv) => ({
      ...inv,
      guests: guests.filter((g) => String(g.invitationId) === String(inv._id)),
    }));
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.put('/:id/resubmit', requireAuth, requireRole('department'), async (req, res) => {
  try {
    const invitation = await Invitation.findOne({ _id: req.params.id, departmentId: req.user.departmentId });
    if (!invitation) return res.status(404).json({ message: 'Invitation not found.' });
    if (invitation.status !== 'sent_back') {
      return res.status(400).json({ message: 'Only sent-back invitations can be edited.' });
    }

    const { purpose, scheduledDate, groupOrOrganizationName, guests } = req.body;
    invitation.purpose = purpose || invitation.purpose;
    invitation.scheduledDate = scheduledDate || invitation.scheduledDate;
    invitation.groupOrOrganizationName = groupOrOrganizationName ?? invitation.groupOrOrganizationName;
    invitation.status = 'pending';
    await invitation.save();

    if (Array.isArray(guests) && guests.length > 0) {
      await GuestMember.deleteMany({ invitationId: invitation._id });
      await GuestMember.insertMany(
        guests.map((g) => ({
          invitationId: invitation._id,
          fullName: g.fullName,
          phoneNumber: g.phoneNumber,
          idNumberOrCompany: g.idNumberOrCompany || '',
        }))
      );
      invitation.visitType = guests.length > 1 ? 'group' : 'single';
      await invitation.save();
    }

    await AuditLog.create({
      invitationId: invitation._id,
      actorId: req.user._id,
      action: 'resubmitted',
      note: 'Department updated details and resubmitted for Gatekeeper review.',
    });

    res.json({ message: 'Resubmitted to Gatekeeper queue.', invitation });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.get('/queue', requireAuth, requireRole('gatekeeper'), async (req, res) => {
  try {
    const filter = req.query.status ? { status: req.query.status } : {};
    const invitations = await Invitation.find(filter)
      .populate('departmentId', 'name code contactPhone')
      .populate('createdBy', 'fullName phoneNumber')
      .sort({ createdAt: -1 })
      .lean();
    const ids = invitations.map((inv) => inv._id);
    const guests = await GuestMember.find({ invitationId: { $in: ids } }).lean();
    const result = invitations.map((inv) => ({
      ...inv,
      guests: guests.filter((g) => String(g.invitationId) === String(inv._id)),
    }));
    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.patch('/:id/review', requireAuth, requireRole('gatekeeper'), async (req, res) => {
  try {
    const { action, reviewNote } = req.body;
    const invitation = await Invitation.findById(req.params.id);
    if (!invitation) return res.status(404).json({ message: 'Invitation not found.' });

    if (action === 'send_back' && (!reviewNote || reviewNote.trim().length < 5)) {
      return res.status(400).json({ message: 'A feedback note is required when sending back a request.' });
    }

    if (action === 'approve') {
      invitation.status = 'approved';
      invitation.reviewedBy = req.user._id;
      invitation.reviewNote = reviewNote || null;
      await invitation.save();

      const guests = await GuestMember.find({ invitationId: invitation._id });
      for (const guest of guests) {
        guest.passToken = crypto.randomBytes(16).toString('hex');
        await guest.save();
      }

      await AuditLog.create({
        invitationId: invitation._id,
        actorId: req.user._id,
        action: 'approved',
        note: `Approved ${guests.length} guest pass(es) for phones: ${guests.map((g) => g.phoneNumber).join(', ')}`,
      });

      return res.json({ message: 'Invitation approved and guest passes generated.', invitation, guests });
    }

    if (action === 'send_back' || action === 'reject') {
      invitation.status = action === 'send_back' ? 'sent_back' : 'rejected';
      invitation.reviewedBy = req.user._id;
      invitation.reviewNote = reviewNote.trim();
      await invitation.save();

      await AuditLog.create({
        invitationId: invitation._id,
        actorId: req.user._id,
        action: invitation.status,
        note: reviewNote.trim(),
      });

      return res.json({ message: `Invitation marked as ${invitation.status}.`, invitation });
    }

    res.status(400).json({ message: 'Invalid review action.' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

router.post('/check-in', requireAuth, requireRole('gatekeeper'), async (req, res) => {
  try {
    const { phoneNumber, passToken } = req.body;
    const query = passToken ? { passToken } : { phoneNumber };

    const guest = await GuestMember.findOne(query).populate({
      path: 'invitationId',
      populate: { path: 'departmentId', select: 'name contactPhone' },
    });

    if (!guest || !guest.invitationId || guest.invitationId.status !== 'approved') {
      return res.status(404).json({ valid: false, message: 'No approved pass found for this phone/token.' });
    }

    guest.checkedIn = true;
    guest.checkedInAt = new Date();
    await guest.save();

    await AuditLog.create({
      invitationId: guest.invitationId._id,
      actorId: req.user._id,
      action: 'checked_in',
      note: `Guest ${guest.fullName} (${guest.phoneNumber}) checked in at gate.`,
    });

    res.json({
      valid: true,
      message: `Guest ${guest.fullName} checked in. Alert host phone ${guest.invitationId.hostPhoneNumber}.`,
      guest,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

module.exports = router;